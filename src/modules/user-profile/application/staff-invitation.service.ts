import { Injectable } from '@nestjs/common';
import { ConflictError } from '#src/common/errors/business-errors.js';
import { AuditLog } from '#src/infrastructure/audit/audit-log.port.js';
import { TransactionRunner } from '#src/infrastructure/database/transaction-runner.port.js';
import { AuthService } from '#src/modules/auth/services/auth.service.js';
import { StaffAccountService } from '#src/modules/user-profile/application/staff-account.service.js';
import { STAFF_NOT_PENDING } from '#src/modules/user-profile/domain/staff-account-rules.js';
import type { StaffAccountView } from '#src/modules/user-profile/domain/staff-account.model.js';

/**
 * Mời Quản lý shop bằng Lời mời (US-1001 AC1, AC4): Admin chỉ nhập email, người được mời tự đặt mật khẩu. Tạo Tài
 * khoản, phát link và ghi audit trong một giao dịch; gửi thư sau commit (ADR-0003).
 */
@Injectable()
export class StaffInvitationService {
  constructor(
    private readonly staffAccounts: StaffAccountService,
    private readonly auth: AuthService,
    private readonly auditLog: AuditLog,
    private readonly transactionRunner: TransactionRunner,
  ) {}

  /** Email đã thuộc bất kỳ Tài khoản nào: `409`. */
  async invite(email: string, actorUserId: string): Promise<StaffAccountView> {
    const { id, link } = await this.transactionRunner.run(async () => {
      const accountId = await this.auth.createInvitedStaff(email);
      const invitationLink = await this.auth.issueSetPasswordLink(accountId, 'INVITATION');
      await this.auditLog.record({
        actorUserId,
        action: 'staff.invite',
        entityType: 'user',
        entityId: accountId,
        after: { email, role: 'STAFF', status: 'PENDING' },
      });
      return { id: accountId, link: invitationLink };
    });

    await this.auth.deliverInvitation(email, link);
    return this.staffAccounts.findOneStaff(id);
  }

  /** Chỉ Quản lý shop Chờ kích hoạt (`409` nếu không); Lời mời cũ hết hiệu lực. */
  async resend(id: string, actorUserId: string): Promise<StaffAccountView> {
    const { email, link } = await this.transactionRunner.run(async () => {
      const staff = await this.staffAccounts.lockStaff(id);
      if (staff.status !== 'PENDING') throw new ConflictError(STAFF_NOT_PENDING);
      const invitationLink = await this.auth.issueSetPasswordLink(id, 'INVITATION');
      await this.auditLog.record({ actorUserId, action: 'staff.invitation.resend', entityType: 'user', entityId: id, after: { email: staff.email } });
      return { email: staff.email, link: invitationLink };
    });

    await this.auth.deliverInvitation(email, link);
    return this.staffAccounts.findOneStaff(id);
  }
}
