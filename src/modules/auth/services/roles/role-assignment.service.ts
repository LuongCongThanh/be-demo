import { Injectable } from '@nestjs/common';
import { ConflictError, NotFoundError } from '#src/common/errors/business-errors.js';
import { AuditLog } from '#src/infrastructure/audit/audit-log.port.js';
import { TransactionRunner } from '#src/infrastructure/database/transaction-runner.port.js';
import { AuthTokenRepository } from '#src/modules/auth/services/contracts/auth-token.repository.js';
import { RoleRepository } from '#src/modules/auth/services/contracts/role.repository.js';
import { ADMIN_ROLE_ALREADY_ASSIGNED, ROLE_NOT_FOUND, SOLE_ADMIN_KEEPS_ROLE, isAdminRole } from '#src/modules/auth/models/role-rules.js';
import { ACCOUNT_NOT_FOUND } from '#src/modules/auth/models/auth-rules.js';
import type { AccountRoles, InternalAccountRef, Role } from '#src/modules/auth/models/role.model.js';

/**
 * Gán/gỡ Vai trò của Tài khoản nội bộ (task 17). Mỗi thay đổi kết thúc phiên của Tài khoản và ghi audit
 * trong cùng một giao dịch. Thứ tự khoá: Vai trò rồi Tài khoản (cùng thứ tự với `RoleService`, tránh
 * deadlock); khoá Vai trò còn chặn hai request đồng thời cùng gán `Admin` cho hai Tài khoản.
 */
@Injectable()
export class RoleAssignmentService {
  constructor(
    private readonly roles: RoleRepository,
    private readonly auditLog: AuditLog,
    private readonly transactionRunner: TransactionRunner,
    private readonly tokens: AuthTokenRepository,
  ) {}

  async findAccountRoles(accountId: string): Promise<AccountRoles> {
    this.requireAccount(await this.roles.findInternalAccount(accountId));
    return { accountId, roles: await this.roles.findHeldRoles(accountId) };
  }

  /** Idempotent: tài khoản đã giữ Vai trò thì trả nguyên trạng, không ghi audit, không thu hồi phiên. */
  async assignRole(accountId: string, roleId: string, actorUserId: string): Promise<AccountRoles> {
    return this.transactionRunner.run(async () => {
      const role = this.requireRole(await this.roles.findById(roleId, { lockForUpdate: true }));
      this.requireAccount(await this.roles.findInternalAccount(accountId, { lockForUpdate: true }));

      const held = await this.roles.findHeldRoles(accountId);
      if (held.some((r) => r.id === roleId)) return { accountId, roles: held };

      if (isAdminRole(role) && (await this.roles.hasOtherHolder(roleId, accountId))) {
        throw new ConflictError(ADMIN_ROLE_ALREADY_ASSIGNED);
      }

      await this.roles.assign(accountId, roleId);
      await this.roles.endSessions([accountId]);
      await this.tokens.revokeRefreshTokensOf([accountId]);
      const roles = await this.roles.findHeldRoles(accountId);
      await this.auditLog.record({
        actorUserId,
        action: 'account.role.assign',
        entityType: 'user',
        entityId: accountId,
        before: { roles: held.map((r) => r.name) },
        after: { roles: roles.map((r) => r.name), assigned: role.name },
      });
      return { accountId, roles };
    });
  }

  async removeRoleFromAccount(accountId: string, roleId: string, actorUserId: string): Promise<AccountRoles> {
    return this.transactionRunner.run(async () => {
      const role = this.requireRole(await this.roles.findById(roleId, { lockForUpdate: true }));
      const account = this.requireAccount(await this.roles.findInternalAccount(accountId, { lockForUpdate: true }));

      const held = await this.roles.findHeldRoles(accountId);
      if (!held.some((r) => r.id === roleId)) throw new NotFoundError('The account does not hold this role');

      if (isAdminRole(role) && account.status === 'ACTIVE') {
        if (!(await this.roles.hasOtherHolder(roleId, accountId, { activeOnly: true }))) {
          throw new ConflictError(SOLE_ADMIN_KEEPS_ROLE);
        }
      }

      await this.roles.unassign(accountId, roleId);
      await this.roles.endSessions([accountId]);
      await this.tokens.revokeRefreshTokensOf([accountId]);
      const roles = await this.roles.findHeldRoles(accountId);
      await this.auditLog.record({
        actorUserId,
        action: 'account.role.remove',
        entityType: 'user',
        entityId: accountId,
        before: { roles: held.map((r) => r.name) },
        after: { roles: roles.map((r) => r.name), removed: role.name },
      });
      return { accountId, roles };
    });
  }

  private requireRole(role: Role | null): Role {
    if (!role) throw new NotFoundError(ROLE_NOT_FOUND);
    return role;
  }

  /** Tài khoản nội bộ = loại STAFF hoặc ADMIN. Khách hàng không có Vai trò RBAC → 404. */
  private requireAccount(account: InternalAccountRef | null): InternalAccountRef {
    if (!account) throw new NotFoundError(ACCOUNT_NOT_FOUND);
    return account;
  }
}
