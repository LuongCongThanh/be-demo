import { Injectable } from '@nestjs/common';
import type { Permission } from '#src/security/contracts/permission.enum.js';
import { ConflictError, NotFoundError } from '#src/common/errors/business-errors.js';
import type { Paginated } from '#src/common/pagination/paginate.js';
import { AuditLog, type AuditJson } from '#src/infrastructure/audit/audit-log.port.js';
import { TransactionRunner } from '#src/infrastructure/database/transaction-runner.port.js';
import { AuthService } from '#src/modules/identity/auth/application/auth.service.js';
import { RoleRepository } from '#src/modules/identity/access/application/ports/role.repository.js';
import {
  ADMIN_ROLE_READ_ONLY,
  ROLE_NAME_IN_USE,
  ROLE_NOT_FOUND,
  SOLE_ADMIN_NOT_DISABLED,
  SYSTEM_ROLE_NOT_DELETABLE,
  SYSTEM_ROLE_NOT_RENAMEABLE,
  grantedPermissions,
  isAdminRole,
  permissionGroups,
  sortedUnique,
} from '#src/modules/identity/access/domain/role-rules.js';
import type {
  AccountClaims,
  NewRole,
  PermissionGroup,
  Role,
  RoleChanges,
} from '#src/modules/identity/access/domain/role.model.js';

export interface RoleEdit {
  name?: string;
  description?: string;
  permissions?: Permission[];
}

export function roleSnapshot(role: Role): AuditJson {
  return { name: role.name, description: role.description, permissions: grantedPermissions(role) };
}

/**
 * Vai trò và Quyền (task 17), cộng phần công khai cho feature khác (`assertNotAdminHolder`).
 *
 * Quy tắc chung:
 * - Mọi thay đổi làm đổi Quyền hiệu lực của một Tài khoản (đổi Quyền hoặc tên Vai trò đang được gán)
 *   chạy trong MỘT giao dịch cùng với: tăng `session_version` (access token cũ → 401) và thu hồi
 *   refresh token đang hoạt động (`/auth/refresh` không so `session_version`), rồi ghi audit.
 * - Vai trò `Admin`: read-only, luôn bằng toàn bộ enum, chỉ một Tài khoản giữ, không xoá được.
 * - Vai trò hệ thống không xoá, không đổi tên được (code tra theo tên). `Staff` được sửa Quyền/mô tả.
 * - Xoá Vai trò còn đang được gán: TỪ CHỐI (409), không cascade. Gỡ Vai trò khỏi từng tài khoản là một
 *   thao tác có chủ đích (kèm audit + thu hồi phiên); xoá dây chuyền sẽ âm thầm tước Quyền hàng loạt.
 */
@Injectable()
export class AccessService {
  constructor(
    private readonly roles: RoleRepository,
    private readonly auditLog: AuditLog,
    private readonly transactionRunner: TransactionRunner,
    private readonly auth: AuthService,
  ) {}

  listPermissions(): PermissionGroup[] {
    return permissionGroups();
  }

  findAllRoles(page: number, limit: number): Promise<Paginated<Role>> {
    return this.roles.findPage(page, limit);
  }

  async findOneRole(id: string): Promise<Role> {
    return this.requireRole(await this.roles.findById(id));
  }

  async createRole(input: NewRole, actorUserId: string): Promise<Role> {
    if (await this.roles.nameTaken(input.name)) throw new ConflictError(ROLE_NAME_IN_USE);
    return this.transactionRunner.run(async () => {
      const role = await this.roles.create(input);
      await this.auditLog.record({
        actorUserId,
        action: 'role.create',
        entityType: 'role',
        entityId: role.id,
        after: roleSnapshot(role),
      });
      return role;
    });
  }

  async updateRole(id: string, dto: RoleEdit, actorUserId: string): Promise<Role> {
    return this.transactionRunner.run(async () => {
      const before = this.requireRole(await this.roles.findById(id, { lockForUpdate: true }));
      if (isAdminRole(before)) throw new ConflictError(ADMIN_ROLE_READ_ONLY);

      const renaming = dto.name !== undefined && dto.name !== before.name;
      if (renaming && before.isSystem) throw new ConflictError(SYSTEM_ROLE_NOT_RENAMEABLE);
      if (renaming && (await this.roles.nameTaken(dto.name!, id))) throw new ConflictError(ROLE_NAME_IN_USE);

      const beforePermissions = grantedPermissions(before);
      const nextPermissions = dto.permissions ? sortedUnique(dto.permissions) : beforePermissions;
      const permissionsChanged = nextPermissions.join() !== beforePermissions.join();
      const descriptionChanged = dto.description !== undefined && dto.description !== before.description;
      if (!renaming && !permissionsChanged && !descriptionChanged) return before;

      const changes: RoleChanges = {
        ...(renaming && { name: dto.name }),
        ...(descriptionChanged && { description: dto.description }),
      };
      await this.roles.update(id, changes);
      if (permissionsChanged) await this.roles.replacePermissions(id, nextPermissions);

      // Quyền hoặc tên Vai trò (nằm trong claim `roles`) đổi → mọi tài khoản đang giữ Vai trò phải
      // đăng nhập lại để nhận claim mới.
      let affectedAccountIds: string[] = [];
      if (renaming || permissionsChanged) {
        affectedAccountIds = await this.roles.findHolderIds(id);
        await this.roles.endSessions(affectedAccountIds);
        await this.auth.revokeRefreshTokens(affectedAccountIds);
      }

      const after = this.requireRole(await this.roles.findById(id));
      await this.auditLog.record({
        actorUserId,
        action: 'role.update',
        entityType: 'role',
        entityId: id,
        before: roleSnapshot(before),
        after: { ...(roleSnapshot(after) as object), sessionsEndedForAccountIds: affectedAccountIds },
      });
      return after;
    });
  }

  async removeRole(id: string, actorUserId: string): Promise<void> {
    await this.transactionRunner.run(async () => {
      const role = this.requireRole(await this.roles.findById(id, { lockForUpdate: true }));
      if (role.isSystem) throw new ConflictError(SYSTEM_ROLE_NOT_DELETABLE);
      if (role.accountCount > 0) {
        throw new ConflictError(`Role is still assigned to ${role.accountCount} account(s); remove it from them first`);
      }
      await this.roles.delete(id);
      await this.auditLog.record({
        actorUserId,
        action: 'role.delete',
        entityType: 'role',
        entityId: id,
        before: roleSnapshot(role),
      });
    });
  }

  /**
   * Gọi từ `InternalAccountService` trong giao dịch vô hiệu hoá (đã khoá dòng user): tài khoản đang
   * giữ Vai trò `Admin` là Admin duy nhất → không được vô hiệu hoá.
   */
  async assertNotAdminHolder(accountId: string): Promise<void> {
    if (await this.roles.holdsAdminRole(accountId)) throw new ConflictError(SOLE_ADMIN_NOT_DISABLED);
  }

  /** Vai trò + Quyền thực của Tài khoản, để auth đưa vào access token. `Admin` luôn bằng toàn bộ enum. */
  async resolveClaims(accountId: string): Promise<AccountClaims> {
    const granted = await this.roles.findGrantedRoles(accountId);
    const permissions = new Set<Permission>();
    for (const role of granted) for (const permission of grantedPermissions(role)) permissions.add(permission);
    return { roles: granted.map((r) => r.name).sort(), permissions: [...permissions].sort() };
  }

  private requireRole(role: Role | null): Role {
    if (!role) throw new NotFoundError(ROLE_NOT_FOUND);
    return role;
  }
}
