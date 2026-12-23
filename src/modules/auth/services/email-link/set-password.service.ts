import { Injectable } from '@nestjs/common';
import { Clock } from '#src/infrastructure/clock/clock.port.js';
import { InvalidInputError } from '#src/common/errors/business-errors.js';
import { TransactionRunner } from '#src/infrastructure/database/transaction-runner.port.js';
import { PasswordService } from '#src/modules/auth/services/password/password.service.js';
import { AccountRepository } from '#src/modules/auth/services/contracts/account.repository.js';
import { AuthTokenRepository } from '#src/modules/auth/services/contracts/auth-token.repository.js';
import { ConsentEvidence } from '#src/modules/auth/services/contracts/consent-evidence.port.js';
import { EmailTokenRepository } from '#src/modules/auth/services/contracts/email-token.repository.js';
import { SessionIssuerService, type LoginResult } from '#src/modules/auth/services/login/session-issuer.service.js';
import { consentMustBeRecorded } from '#src/modules/auth/utils/require-consent.util.js';
import { TokenService } from '#src/modules/auth/services/token.service.js';
import { accountAcceptsToken, EmailTokenType, INVALID_LINK_MESSAGE, isUsable } from '#src/modules/auth/models/email-token.model.js';

function invalidLink(): InvalidInputError {
  return new InvalidInputError(INVALID_LINK_MESSAGE, { code: 'invalid_link' });
}

export interface SetPasswordInput {
  token: string;
  password: string;
  /** Chỉ cần khi kích hoạt Tài khoản chưa có Bằng chứng đồng ý (Ticket 103). */
  consent?: boolean;
}

/** Đặt mật khẩu bằng link email (`POST /auth/set-password`): kích hoạt, chấp nhận Lời mời hoặc đặt lại, rồi cấp phiên mới. */
@Injectable()
export class SetPasswordService {
  constructor(
    private readonly accounts: AccountRepository,
    private readonly consents: ConsentEvidence,
    private readonly emailTokens: EmailTokenRepository,
    private readonly refreshTokens: AuthTokenRepository,
    private readonly passwords: PasswordService,
    private readonly tokenService: TokenService,
    private readonly issuer: SessionIssuerService,
    private readonly transactionRunner: TransactionRunner,
    private readonly clock: Clock,
  ) {}

  async setPassword(input: SetPasswordInput): Promise<LoginResult> {
    const tokenHash = this.tokenService.hashRawToken(input.token);
    // Băm trước giao dịch (argon2 chậm có chủ đích) và trước khi đụng tới token: lỗi khi băm không đốt link.
    const passwordHash = await this.passwords.hash(input.password);

    // Mọi lỗi trong giao dịch rollback cả việc đánh dấu token: link chưa bị dùng, không còn phiên mới.
    return this.transactionRunner.run(async () => {
      const found = await this.emailTokens.findByHash(tokenHash);
      if (!found) throw invalidLink();

      // Khoá Tài khoản trước, rồi đọc lại token: phát hành, dùng link, refresh và đổi trạng thái cùng khoá dòng
      // này, nên trạng thái token và Tài khoản đọc dưới đây không đổi tới khi giao dịch kết thúc.
      const account = await this.accounts.findById(found.userId, { lockForUpdate: true });
      const token = await this.emailTokens.findByHash(tokenHash);
      if (!account || !token || !isUsable(token, this.clock.now()) || !accountAcceptsToken(token.type, account)) throw invalidLink();
      const resetting = token.type === EmailTokenType.PASSWORD_RESET;
      // Link đã hợp lệ mới xét đồng ý: link sai luôn trả `invalid_link`. Thiếu đồng ý thì dừng trước khi dùng token.
      // Chỉ Khách hàng kích hoạt cần Bằng chứng đồng ý; Lời mời Quản lý shop không (Ticket 97).
      const mustRecordConsent = token.type === EmailTokenType.ACTIVATION && (await consentMustBeRecorded(this.consents, account.id, input.consent));
      if (!(await this.emailTokens.consume(token))) throw invalidLink();

      const updated = await this.accounts.setPasswordFromLink(account.id, {
        passwordHash,
        activate: !resetting,
        // Đặt lại: access token cũ (version cũ) bị JWT strategy từ chối; refresh token cũ thu hồi ngay dưới đây.
        bumpSessionVersion: resetting,
        // Mở được link là chứng minh sở hữu email (ADR 0022).
        emailVerifiedAt: account.emailVerifiedAt ?? this.clock.now(),
      });
      if (resetting) await this.refreshTokens.revokeRefreshTokensOf([account.id]);
      if (mustRecordConsent) await this.consents.recordDataProcessingConsent(account.id, 'ACCOUNT');

      return this.issuer.issueLogin(updated);
    });
  }
}
