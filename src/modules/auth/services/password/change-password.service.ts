import { Injectable } from '@nestjs/common';
import { InvalidInputError, UnauthenticatedError } from '#src/common/errors/business-errors.js';
import { TransactionRunner } from '#src/infrastructure/database/transaction-runner.port.js';
import { AccountRepository } from '#src/modules/auth/services/contracts/account.repository.js';
import { AuthTokenRepository } from '#src/modules/auth/services/contracts/auth-token.repository.js';
import { SessionIssuerService, type LoginResult } from '#src/modules/auth/services/login/session-issuer.service.js';
import { PasswordService } from '#src/modules/auth/services/password/password.service.js';
import type { Account } from '#src/modules/auth/models/account.model.js';

/** Phiên đang gọi: Tài khoản và `session_version` của access token. */
export interface CallerSession {
  accountId: string;
  sessionVersion: number;
}

export interface ChangePasswordInput {
  currentPassword: string;
  newPassword: string;
}

const SESSION_ENDED_MESSAGE = 'This session is no longer valid; sign in again';

function isCallersLiveSession(account: Account | null, session: CallerSession): account is Account {
  return account?.status === 'ACTIVE' && account.sessionVersion === session.sessionVersion;
}

/** Đổi mật khẩu khi đang đăng nhập, mọi loại Tài khoản (BR-AUTH-03, US-507, US-1204). */
@Injectable()
export class ChangePasswordService {
  constructor(
    private readonly accounts: AccountRepository,
    private readonly refreshTokens: AuthTokenRepository,
    private readonly passwords: PasswordService,
    private readonly issuer: SessionIssuerService,
    private readonly transactionRunner: TransactionRunner,
  ) {}

  /**
   * Kiểm mật khẩu hiện tại và băm mật khẩu mới ngoài giao dịch (argon2 chậm có chủ đích), rồi dưới khoá dòng `users`
   * kiểm lại phiên và hash đã kiểm: logout-all, đặt lại mật khẩu hay vô hiệu hoá chạy song song đều tăng version nên
   * request này dừng với 401. Thành công thì tăng `session_version`, thu hồi mọi refresh token và cấp cặp mới cho
   * phiên đang gọi trong cùng giao dịch (BR-AUTH-06); caller chỉ gửi cookie sau commit.
   */
  async changePassword(session: CallerSession, input: ChangePasswordInput): Promise<LoginResult> {
    const account = await this.accounts.findById(session.accountId);
    if (!isCallersLiveSession(account, session)) throw new UnauthenticatedError(SESSION_ENDED_MESSAGE);
    const verifiedHash = account.passwordHash;
    if (!verifiedHash) {
      throw new InvalidInputError('This account has no password yet; use forgot password to set one', { code: 'password_not_set' });
    }
    if (!(await this.passwords.verify(verifiedHash, input.currentPassword))) {
      throw new InvalidInputError('Current password is incorrect', { code: 'current_password_incorrect' });
    }
    const passwordHash = await this.passwords.hash(input.newPassword);

    return this.transactionRunner.run(async () => {
      const locked = await this.accounts.findById(session.accountId, { lockForUpdate: true });
      if (!isCallersLiveSession(locked, session) || locked.passwordHash !== verifiedHash) {
        throw new UnauthenticatedError(SESSION_ENDED_MESSAGE);
      }
      const updated = await this.accounts.changePassword(locked.id, passwordHash);
      await this.refreshTokens.revokeRefreshTokensOf([locked.id]);
      return this.issuer.issueLogin(updated);
    });
  }
}
