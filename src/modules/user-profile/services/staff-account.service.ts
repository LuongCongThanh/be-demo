import { Injectable } from '@nestjs/common';
import { NotFoundError } from '#src/common/errors/business-errors.js';
import type { Paginated } from '#src/common/pagination/paginate.js';
import { AuditLog } from '#src/infrastructure/audit/audit-log.port.js';
import { TransactionRunner } from '#src/infrastructure/database/transaction-runner.port.js';
import { AuthService } from '#src/modules/auth/services/auth.service.js';
import { StaffAccountRepository } from '#src/modules/user-profile/services/contracts/staff-account.repository.js';
import { STAFF_NOT_FOUND } from '#src/modules/user-profile/models/staff-account-rules.js';
import type { StaffAccount, StaffAccountView, StaffChanges } from '#src/modules/user-profile/models/staff-account.model.js';

/**
 * Admin xem và sửa Tài khoản Quản lý shop (US-1001). Mọi truy vấn lọc `role: STAFF`, nên `:id` của
 * Admin/Khách hàng → 404: không đường nào ở đây chạm được Tài khoản không phải Staff.
 *
 * Email, mật khẩu, Trạng thái và Phiên đăng nhập là việc của `auth` (`AuthService`); module này
 * chỉ ghi cột hồ sơ và audit của thao tác back-office, trong cùng giao dịch với thay đổi của `auth`.
 */
@Injectable()
export class StaffAccountService {
  constructor(
    private readonly accounts: StaffAccountRepository,
    private readonly auth: AuthService,
    private readonly auditLog: AuditLog,
    private readonly transactionRunner: TransactionRunner,
  ) {}

  async findOneStaff(id: string): Promise<StaffAccountView> {
    const [view] = await this.withInvitations([this.requireStaff(await this.accounts.findStaff(id))]);
    return view;
  }

  async findAllStaff(page: number, limit: number): Promise<Paginated<StaffAccountView>> {
    const result = await this.accounts.findStaffPage(page, limit);
    return { ...result, data: await this.withInvitations(result.data) };
  }

  /**
   * Đổi họ tên và/hoặc email trong một giao dịch, ghi một dòng audit `staff.update` chỉ gồm trường đổi. Đổi email: `auth`
   * xoá mật khẩu và thu hồi mọi phiên/link, rồi phát Lời mời mới tới email mới; thư gửi sau commit (US-1001 AC5).
   */
  async updateStaff(id: string, changes: StaffChanges, actorUserId: string): Promise<StaffAccountView> {
    const invitation = await this.transactionRunner.run(async () => {
      const current = this.requireStaff(await this.accounts.findStaff(id, { lockForUpdate: true }));
      const before: Record<string, string | null> = {};
      const after: Record<string, string | null> = {};
      let pending: { email: string; link: string } | null = null;

      if (changes.email !== undefined && changes.email !== current.email) {
        const status = await this.auth.changeStaffEmail(id, changes.email);
        if (status === 'PENDING') pending = { email: changes.email, link: await this.auth.issueSetPasswordLink(id, 'INVITATION') };
        Object.assign(before, { email: current.email, status: current.status });
        Object.assign(after, { email: changes.email, status });
      }
      if (changes.fullName !== undefined && changes.fullName !== current.fullName) {
        await this.accounts.updateName(id, changes.fullName);
        Object.assign(before, { fullName: current.fullName });
        Object.assign(after, { fullName: changes.fullName });
      }
      // Không có gì đổi → không ghi audit rỗng nghĩa.
      if (Object.keys(after).length > 0) {
        await this.auditLog.record({ actorUserId, action: 'staff.update', entityType: 'user', entityId: id, before, after });
      }
      return pending;
    });

    if (invitation) await this.auth.deliverInvitation(invitation.email, invitation.link);
    return this.findOneStaff(id);
  }

  /** Khoá dòng `users` và trả Staff; Admin/Khách hàng/không tồn tại → 404. Gọi trong giao dịch. */
  async lockStaff(id: string): Promise<StaffAccount> {
    return this.requireStaff(await this.accounts.findStaff(id, { lockForUpdate: true }));
  }

  private async withInvitations(staff: StaffAccount[]): Promise<StaffAccountView[]> {
    const invitations = await this.auth.invitationsOf(staff.map((account) => account.id));
    return staff.map((account) => ({ ...account, invitation: invitations.get(account.id) ?? null }));
  }

  private requireStaff(staff: StaffAccount | null): StaffAccount {
    if (!staff) throw new NotFoundError(STAFF_NOT_FOUND);
    return staff;
  }
}
