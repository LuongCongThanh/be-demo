import { Injectable } from '@nestjs/common';
import { AuditLog } from '#src/infrastructure/audit/audit-log.port.js';
import { TransactionRunner } from '#src/infrastructure/database/transaction-runner.port.js';
import { AuthService } from '#src/modules/auth/services/auth.service.js';
import { StaffAccountService } from '#src/modules/user-profile/application/staff-account.service.js';
import type { StaffAccountView } from '#src/modules/user-profile/domain/staff-account.model.js';

/**
 * Vô hiệu hoá và bật lại Quản lý shop (US-1001 AC6). Idempotent: Tài khoản đã ở trạng thái đích thì trả nguyên trạng,
 * không ghi Lần khoá hay audit lần hai. Khoá dòng `users` trước để hai request đồng thời không cùng thấy trạng thái cũ.
 */
@Injectable()
export class StaffStatusService {
  constructor(
    private readonly staffAccounts: StaffAccountService,
    private readonly auth: AuthService,
    private readonly auditLog: AuditLog,
    private readonly transactionRunner: TransactionRunner,
  ) {}

  /** Mọi phiên và Lời mời đang chờ mất hiệu lực ngay; ghi một Lần khoá (BR-AUTH-06). */
  async disable(id: string, reason: string | undefined, actorUserId: string): Promise<StaffAccountView> {
    await this.transactionRunner.run(async () => {
      const current = await this.staffAccounts.lockStaff(id);
      if (current.status === 'DISABLED') return;
      await this.auth.disableAccount({ accountId: id, actorId: actorUserId, reason });
      await this.auditLog.record({
        actorUserId,
        action: 'staff.disable',
        entityType: 'user',
        entityId: id,
        before: { status: current.status },
        after: { status: 'DISABLED' },
        reason,
      });
    });
    return this.staffAccounts.findOneStaff(id);
  }

  /** Đã có mật khẩu thì Hoạt động; chưa có thì Chờ kích hoạt và Admin gửi lại Lời mời (không tự gửi thư). */
  async enable(id: string, actorUserId: string): Promise<StaffAccountView> {
    await this.transactionRunner.run(async () => {
      const current = await this.staffAccounts.lockStaff(id);
      if (current.status !== 'DISABLED') return;
      const status = await this.auth.enableAccount(id);
      await this.auditLog.record({
        actorUserId,
        action: 'staff.enable',
        entityType: 'user',
        entityId: id,
        before: { status: current.status },
        after: { status },
      });
    });
    return this.staffAccounts.findOneStaff(id);
  }
}
