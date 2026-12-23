import { Injectable } from '@nestjs/common';
import { Clock } from '#src/infrastructure/clock/clock.port.js';
import { UnauthenticatedError } from '#src/common/errors/business-errors.js';
import { TransactionRunner } from '#src/infrastructure/database/transaction-runner.port.js';
import { PasswordService } from '#src/modules/auth/services/password/password.service.js';
import { AccountRepository } from '#src/modules/auth/services/contracts/account.repository.js';
import { AuthTokenRepository } from '#src/modules/auth/services/contracts/auth-token.repository.js';
import { SessionIssuerService, type LoginResult } from '#src/modules/auth/services/login/session-issuer.service.js';
import { TokenService } from '#src/modules/auth/services/token.service.js';
import { surfaceAcceptsAccountType, type ClientSurface } from '#src/modules/auth/models/client-surface.js';

export type { LoginResult };

export interface RefreshTokenResult {
  accessToken: string;
  newRawRefreshToken: string;
}

type RotationOutcome = { kind: 'rotated'; result: RefreshTokenResult } | { kind: 'invalid' } | { kind: 'reused' };

@Injectable()
export class SessionService {
  constructor(
    private readonly accounts: AccountRepository,
    private readonly tokens: AuthTokenRepository,
    private readonly passwordService: PasswordService,
    private readonly tokenService: TokenService,
    private readonly issuer: SessionIssuerService,
    private readonly transactionRunner: TransactionRunner,
    private readonly clock: Clock,
  ) {}

  async login(input: { email: string; password: string }, surface: ClientSurface): Promise<LoginResult> {
    const user = await this.accounts.findByEmail(input.email);

    // Không tồn tại → lỗi generic, KHÔNG phân biệt với sai password (chống
    // enumeration, xem 05-login.md).
    if (!user) {
      throw new UnauthenticatedError('Invalid email or password');
    }

    // Không khoá Tài khoản sau nhiều lần sai (BR-AUTH-07, ADR 0022): chống dò
    // mật khẩu chỉ bằng rate limit theo IP của POST /auth/login.
    // Chờ kích hoạt chưa có mật khẩu: cùng lỗi với sai mật khẩu (BR-AUTH-01).
    const passwordValid = user.passwordHash !== null && (await this.passwordService.verify(user.passwordHash, input.password));
    if (!passwordValid) {
      throw new UnauthenticatedError('Invalid email or password');
    }
    // Kiểm tra CẢ HAI trục trạng thái (quyết định #15) — SAU khi đã xác nhận
    // password đúng, để không lộ thêm thông tin cho kẻ đoán sai password.
    // Lỗi chung, giống sai mật khẩu: không lộ việc tài khoản (vd. Staff đã
    // nghỉ việc) tồn tại nhưng bị vô hiệu hoá.
    // Sai bề mặt (BR-AUTH-08) kiểm cùng chỗ với DISABLED: cùng lỗi, cùng thời
    // điểm so mật khẩu, nên phản hồi không lộ loại Tài khoản.
    if (user.status !== 'ACTIVE' || !surfaceAcceptsAccountType(surface, user.role)) {
      throw new UnauthenticatedError('Invalid email or password');
    }
    if (!user.emailVerifiedAt) {
      throw new UnauthenticatedError('Email is not verified');
    }

    return this.issuer.issueLogin(user);
  }

  async refreshToken(rawRefreshToken: string | undefined): Promise<RefreshTokenResult> {
    if (!rawRefreshToken) {
      throw new UnauthenticatedError('Missing refresh token');
    }

    const tokenHash = this.tokenService.hashRawToken(rawRefreshToken);
    const record = await this.tokens.findRefreshSession(tokenHash);

    if (!record) {
      throw new UnauthenticatedError('Invalid refresh token');
    }

    // Reuse detection (quyết định #3): token đã xoay vòng mà còn được gửi lại nghĩa là một bản sao cũ đã lộ.
    // Revoke TOÀN BỘ session của user, buộc login lại ở mọi thiết bị. Token bị thu hồi vì logout-all, đổi mật
    // khẩu hay vô hiệu hoá chỉ không hợp lệ: thiết bị cũ refresh không được làm mất phiên mới cấp sau đó.
    if (record.rotatedAt) {
      return this.revokeAllSessionsAsReuseDetected(record.userId);
    }
    if (record.revokedAt) {
      throw new UnauthenticatedError('Invalid refresh token');
    }

    if (record.expiresAt < this.clock.now()) {
      throw new UnauthenticatedError('Refresh token has expired');
    }

    const outcome = await this.rotate(record.id, record.userId);
    // Thu hồi mọi phiên khi gặp reuse nằm NGOÀI giao dịch xoay vòng: ném lỗi trong giao dịch sẽ rollback cả lệnh thu hồi.
    if (outcome.kind === 'reused') return this.revokeAllSessionsAsReuseDetected(record.userId);
    if (outcome.kind === 'invalid') throw new UnauthenticatedError('Invalid refresh token');
    return outcome.result;
  }

  /**
   * Xoay vòng trong một giao dịch, sau khi khoá dòng `users` (cùng khoá với đổi trạng thái và dùng link email):
   * trạng thái và `session_version` đọc sau khoá nên không cấp phiên từ dữ liệu đã cũ. Chỉ `ACTIVE` được refresh.
   */
  private rotate(refreshTokenId: string, userId: string): Promise<RotationOutcome> {
    return this.transactionRunner.run(async (): Promise<RotationOutcome> => {
      const account = await this.accounts.findById(userId, { lockForUpdate: true });
      if (account?.status !== 'ACTIVE') return { kind: 'invalid' };

      // "Claim" bằng conditional update (revokedAt vẫn null lúc ghi). Thua race với một lần xoay vòng khác là
      // reuse; token vừa bị thu hồi bởi logout-all, đổi mật khẩu hay vô hiệu hoá chỉ không hợp lệ.
      const claim = await this.tokens.claimRefreshToken(refreshTokenId);
      if (claim === 'rotated') return { kind: 'reused' };
      if (claim === 'revoked') return { kind: 'invalid' };

      const newRawRefreshToken = await this.tokenService.createRefreshToken(account.id);
      return { kind: 'rotated', result: { accessToken: this.issuer.signAccessToken(account), newRawRefreshToken } };
    });
  }

  // Revoke TOÀN BỘ session của user (không chỉ 1 token) rồi reject —
  // dùng chung cho cả 2 tình huống được coi là reuse: token có revokedAt
  // != null thật sự, và thua race khi claim quyền rotation (quyết định #3).
  private async revokeAllSessionsAsReuseDetected(userId: string): Promise<never> {
    await this.tokens.revokeRefreshTokensOf([userId]);
    throw new UnauthenticatedError('Refresh token has been revoked — all login sessions have been logged out for security reasons');
  }

  async logout(rawRefreshToken: string): Promise<void> {
    // Revoke đúng 1 refresh token (nếu tồn tại và chưa revoke) — không throw
    // lỗi nếu không tìm thấy, để tránh lộ thông tin token có hợp lệ hay không.
    await this.tokens.revokeRefreshToken(this.tokenService.hashRawToken(rawRefreshToken));
  }

  /**
   * Mọi access token cũ → 401 (version mới) và mọi refresh token bị thu hồi, trong cùng giao dịch và sau khoá dòng
   * `users` mà refresh cũng giữ: refresh chạy song song không cấp lại phiên version cũ. Không cấp phiên mới.
   */
  async logoutAll(userId: string): Promise<void> {
    await this.transactionRunner.run(async () => {
      await this.accounts.findById(userId, { lockForUpdate: true });
      await this.accounts.bumpSessionVersion(userId);
      await this.tokens.revokeRefreshTokensOf([userId]);
    });
  }
}
