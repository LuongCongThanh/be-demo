import { Injectable } from '@nestjs/common';
import { ConflictError, NotFoundError } from '#src/common/errors/business-errors.js';
import type { Paginated } from '#src/common/pagination/paginate.js';
import { AuditLog } from '#src/infrastructure/audit/audit-log.port.js';
import { TransactionRunner } from '#src/infrastructure/database/transaction-runner.port.js';
import { AuthService } from '#src/modules/identity/auth/application/auth.service.js';
import { AccessService } from '#src/modules/identity/access/application/access.service.js';
import { PasswordHasher } from '#src/modules/identity/internal-account/application/ports/password-hasher.js';
import { StaffAccountRepository } from '#src/modules/identity/internal-account/application/ports/staff-account.repository.js';
import {
  ACTIVE_ADMIN_EXISTS_MESSAGE,
  EMAIL_IN_USE_MESSAGE,
  STAFF_NOT_FOUND,
} from '#src/modules/identity/internal-account/domain/staff-account-rules.js';
import type {
  AccountStatus,
  InternalAccount,
  StaffAccount,
} from '#src/modules/identity/internal-account/domain/staff-account.model.js';

export interface CreateInternalAccountInput {
  email: string;
  name: string;
  password: string;
  role: 'STAFF' | 'ADMIN';
  /** null = hệ thống (CLI). */
  actorUserId: string | null;
}

/**
 * Tài khoản nội bộ (Admin, Staff).
 *
 * `create`: một chỗ duy nhất kiểm email trùng, hash mật khẩu, tạo user và ghi
 * audit trong cùng transaction (Staff qua API, Admin qua CLI). Mật khẩu phải
 * được validate (IsStrongPassword) ở tầng gọi trước khi vào đây.
 *
 * Các hàm `*Staff`: Admin quản lý Staff (identity.md §4, US-1001). Mọi truy
 * vấn lọc `role: STAFF`, nên `:id` của Admin/Khách hàng → 404: endpoint này
 * không bao giờ chạm được vào Tài khoản không phải Staff — nhờ đó bất biến
 * "luôn còn ≥ 1 Admin active" giữ nguyên (không có đường nào vô hiệu hoá Admin).
 */
@Injectable()
export class InternalAccountService {
  constructor(
    private readonly accounts: StaffAccountRepository,
    private readonly passwords: PasswordHasher,
    private readonly auditLog: AuditLog,
    private readonly access: AccessService,
    private readonly transactionRunner: TransactionRunner,
    private readonly auth: AuthService,
  ) {}

  async create(input: CreateInternalAccountInput): Promise<InternalAccount> {
    if (await this.accounts.emailExists(input.email)) throw new ConflictError(EMAIL_IN_USE_MESSAGE);

    const passwordHash = await this.passwords.hash(input.password);

    return this.transactionRunner.run(async () => {
      if (input.role === 'ADMIN') {
        await this.accounts.lockAdminRole();
        if (await this.accounts.hasActiveAdmin()) throw new ConflictError(ACTIVE_ADMIN_EXISTS_MESSAGE);
      }
      const user = await this.accounts.create({
        email: input.email,
        passwordHash,
        fullName: input.name,
        role: input.role,
      });
      await this.auditLog.record({
        actorUserId: input.actorUserId,
        action: input.role === 'ADMIN' ? 'admin.create' : 'staff.create',
        entityType: 'user',
        entityId: user.id,
        after: { email: user.email, name: user.fullName, role: user.role },
      });
      return user;
    });
  }

  async createStaff(
    dto: { email: string; name: string; password: string },
    actorUserId: string,
  ): Promise<StaffAccount> {
    const user = await this.create({ ...dto, role: 'STAFF', actorUserId });
    return this.requireStaff(await this.accounts.findStaff(user.id));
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
   * Idempotent: Staff đã DISABLED thì trả nguyên trạng, không ghi audit lần
   * hai. Lần đầu: tăng `session_version` (access token cũ → 401 ngay ở
   * JwtStrategy) và thu hồi mọi refresh token, cùng một transaction.
   */
  disableStaff(id: string, actorUserId: string): Promise<StaffAccount> {
    return this.setStaffStatus(id, 'DISABLED', actorUserId);
  }

  enableStaff(id: string, actorUserId: string): Promise<StaffAccount> {
    return this.setStaffStatus(id, 'ACTIVE', actorUserId);
  }

  private async setStaffStatus(id: string, status: AccountStatus, actorUserId: string): Promise<StaffAccount> {
    return this.transactionRunner.run(async () => {
      // Khoá dòng để 2 request disable/enable đồng thời không cùng thấy trạng
      // thái cũ rồi cùng ghi audit.
      const current = this.requireStaff(await this.accounts.findStaff(id, { lockForUpdate: true }));
      if (current.status === status) return current;

      const disabling = status === 'DISABLED';
      // Tài khoản giữ Vai trò Admin là Admin duy nhất: không được vô hiệu hoá.
      if (disabling) await this.access.assertNotAdminHolder(id);
      const user = await this.accounts.updateStatus(id, status);
      if (disabling) await this.auth.revokeRefreshTokens([id]);
      await this.auditLog.record({
        actorUserId,
        action: disabling ? 'staff.disable' : 'staff.enable',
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
