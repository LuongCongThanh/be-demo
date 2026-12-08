import { Injectable } from '@nestjs/common';
import { NotFoundError } from '#src/common/errors/business-errors.js';
import type { Paginated } from '#src/common/pagination/paginate.js';
import { AuditLog } from '#src/infrastructure/audit/audit-log.port.js';
import { TransactionRunner } from '#src/infrastructure/database/transaction-runner.port.js';
import { AuthService } from '#src/modules/auth/application/auth.service.js';
import { StaffAccountRepository } from '#src/modules/user-profile/application/ports/staff-account.repository.js';
import { STAFF_NOT_FOUND } from '#src/modules/user-profile/domain/staff-account-rules.js';
import type { AccountStatus, StaffAccount } from '#src/modules/user-profile/domain/staff-account.model.js';

/**
 * Admin quản lý Tài khoản Quản lý shop (US-1001). Mọi truy vấn lọc `role: STAFF`, nên `:id` của
 * Admin/Khách hàng → 404: không đường nào ở đây chạm được Tài khoản không phải Staff.
 *
 * Tạo Tài khoản, đổi Trạng thái và thu hồi phiên là việc của `auth` (`AuthService`); module này
 * chỉ ghi cột hồ sơ và audit của thao tác back-office.
 */
@Injectable()
export class StaffAccountService {
  constructor(
    private readonly accounts: StaffAccountRepository,
    private readonly auth: AuthService,
    private readonly auditLog: AuditLog,
    private readonly transactionRunner: TransactionRunner,
  ) {}

  async createStaff(dto: { email: string; name: string; password: string }, actorUserId: string): Promise<StaffAccount> {
    const id = await this.auth.createStaffAccount({ email: dto.email, fullName: dto.name, password: dto.password }, actorUserId);
    return this.requireStaff(await this.accounts.findStaff(id));
  }

  async findOneStaff(id: string): Promise<StaffAccount> {
    return this.requireStaff(await this.accounts.findStaff(id));
  }

  findAllStaff(page: number, limit: number): Promise<Paginated<StaffAccount>> {
    return this.accounts.findStaffPage(page, limit);
  }

  async renameStaff(id: string, name: string, actorUserId: string): Promise<StaffAccount> {
    return this.transactionRunner.run(async () => {
      const before = this.requireStaff(await this.accounts.findStaff(id));
      // Tên không đổi → không ghi gì, không có dòng audit rỗng nghĩa.
      if (before.fullName === name) return before;
      const user = await this.accounts.updateName(id, name);
      await this.auditLog.record({
        actorUserId,
        action: 'staff.rename',
        entityType: 'user',
        entityId: id,
        before: { name: before.fullName },
        after: { name: user.fullName },
      });
      return user;
    });
  }

  /**
   * Idempotent: Staff đã DISABLED thì trả nguyên trạng, không ghi audit lần hai. Lần đầu, `auth`
   * tăng `session_version` (access token cũ → 401 ngay) và thu hồi mọi refresh token, cùng giao dịch.
   */
  disableStaff(id: string, actorUserId: string): Promise<StaffAccount> {
    return this.setStaffStatus(id, 'DISABLED', actorUserId);
  }

  enableStaff(id: string, actorUserId: string): Promise<StaffAccount> {
    return this.setStaffStatus(id, 'ACTIVE', actorUserId);
  }

  private async setStaffStatus(id: string, status: AccountStatus, actorUserId: string): Promise<StaffAccount> {
    return this.transactionRunner.run(async () => {
      // Khoá dòng để 2 request disable/enable đồng thời không cùng thấy trạng thái cũ rồi cùng ghi audit.
      const current = this.requireStaff(await this.accounts.findStaff(id, { lockForUpdate: true }));
      if (current.status === status) return current;

      await this.auth.changeStatus(id, status);
      const user = this.requireStaff(await this.accounts.findStaff(id));
      await this.auditLog.record({
        actorUserId,
        action: status === 'DISABLED' ? 'staff.disable' : 'staff.enable',
        entityType: 'user',
        entityId: id,
        before: { status: current.status },
        after: { status: user.status },
      });
      return user;
    });
  }

  private requireStaff(staff: StaffAccount | null): StaffAccount {
    if (!staff) throw new NotFoundError(STAFF_NOT_FOUND);
    return staff;
  }
}
