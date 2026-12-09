import { Injectable } from '@nestjs/common';
import { ConflictError } from '#src/common/errors/business-errors.js';
import { AuditLog } from '#src/infrastructure/audit/audit-log.port.js';
import { TransactionRunner } from '#src/infrastructure/database/transaction-runner.port.js';
import { PasswordService } from '#src/modules/auth/services/password/password.service.js';
import { AccountRepository } from '#src/modules/auth/services/contracts/account.repository.js';
import { AuthTokenRepository } from '#src/modules/auth/services/contracts/auth-token.repository.js';
import { EmailLinkService } from '#src/modules/auth/services/email-link/email-link.service.js';
import type { AccountStatus } from '#src/modules/auth/models/account.model.js';
import type { EmailTokenType } from '#src/modules/auth/models/email-token.model.js';
import { ADMIN_NOT_DISABLED, EMAIL_IN_USE_MESSAGE } from '#src/modules/auth/models/auth-rules.js';

export type { AccountStatus } from '#src/modules/auth/models/account.model.js';
export type { EmailTokenType } from '#src/modules/auth/models/email-token.model.js';

export interface NewStaffAccountInput {
  email: string;
  fullName: string;
  /** Đã validate (IsStrongPassword) ở tầng gọi. */
  password: string;
}

/**
 * Phần công khai của `auth` cho module khác (hiện chỉ `user-profile`). `auth` sở hữu các cột đăng nhập
 * của `users` (email, mật khẩu, trạng thái, `session_version`, loại Tài khoản) và Phiên đăng nhập;
 * module khác đổi những thứ đó qua đây, không ghi thẳng.
 */
@Injectable()
export class AuthService {
  constructor(
    private readonly accounts: AccountRepository,
    private readonly tokens: AuthTokenRepository,
    private readonly passwords: PasswordService,
    private readonly auditLog: AuditLog,
    private readonly transactionRunner: TransactionRunner,
    private readonly emailLinks: EmailLinkService,
  ) {}

  /**
   * Phát hành link đặt mật khẩu dùng một lần; link cũ cùng loại của Tài khoản hết hiệu lực. Gọi NGOÀI giao dịch
   * của caller và gửi email sau khi hàm này trả về (ADR-0003).
   */
  issueSetPasswordLink(accountId: string, type: EmailTokenType): Promise<string> {
    return this.emailLinks.issueSetPasswordLink(accountId, type);
  }

  /** Tạo Tài khoản Quản lý shop và ghi audit `staff.create` trong cùng giao dịch. Trả id. */
  async createStaffAccount(input: NewStaffAccountInput, actorUserId: string): Promise<string> {
    if (await this.accounts.findByEmail(input.email)) throw new ConflictError(EMAIL_IN_USE_MESSAGE);

    // Băm ngoài giao dịch: argon2 chậm có chủ đích, không giữ giao dịch mở trong lúc băm.
    const passwordHash = await this.passwords.hash(input.password);

    return this.transactionRunner.run(async () => {
      const id = await this.accounts.createStaff({ email: input.email, passwordHash, fullName: input.fullName });
      await this.auditLog.record({
        actorUserId,
        action: 'staff.create',
        entityType: 'user',
        entityId: id,
        after: { email: input.email, name: input.fullName, role: 'STAFF' },
      });
      return id;
    });
  }

  /**
   * Đổi Trạng thái Tài khoản. Gọi trong giao dịch đang mở của caller, sau khi caller đã khoá dòng `users`.
   * Vô hiệu hoá: chặn với Tài khoản `ADMIN` (Admin duy nhất, ADR 0023), tăng `session_version` và thu hồi mọi
   * refresh token.
   */
  async changeStatus(accountId: string, status: AccountStatus): Promise<void> {
    const disabling = status === 'DISABLED';
    if (disabling && (await this.accounts.findSessionState(accountId))?.role === 'ADMIN') {
      throw new ConflictError(ADMIN_NOT_DISABLED);
    }
    await this.accounts.updateStatus(accountId, status);
    if (disabling) await this.tokens.revokeRefreshTokensOf([accountId]);
  }
}
