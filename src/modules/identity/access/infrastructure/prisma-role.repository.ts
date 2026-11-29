import { Inject, Injectable } from '@nestjs/common';
import { TransactionHost } from '@nestjs-cls/transactional';
import type { Prisma } from '#src/generated/prisma/client.js';
import { ConflictError } from '#src/common/errors/business-errors.js';
import { paginate, type Paginated } from '#src/common/pagination/paginate.js';
import type { PrismaTransactionHost } from '#src/infrastructure/database/cls-transaction-runner.js';
import { isUniqueViolation, violatedUniqueIndex } from '#src/infrastructure/database/prisma-error.util.js';
import { RoleRepository } from '#src/modules/identity/access/application/ports/role.repository.js';
import { ADMIN_ROLE_NAME, ROLE_NAME_IN_USE } from '#src/modules/identity/access/domain/role-rules.js';
import type {
  GrantedRole,
  InternalAccountRef,
  NewRole,
  Role,
  RoleChanges,
  RoleSummary,
} from '#src/modules/identity/access/domain/role.model.js';

const ROLE_WITH_PERMISSIONS = {
  permissions: { select: { permission: true } },
  _count: { select: { userRoles: true } },
} satisfies Prisma.RoleInclude;
type RoleRow = Prisma.RoleGetPayload<{ include: typeof ROLE_WITH_PERMISSIONS }>;

function toModel(row: RoleRow): Role {
  return {
    id: row.id,
    name: row.name,
    description: row.description,
    isSystem: row.isSystem,
    permissions: row.permissions.map((p) => p.permission),
    accountCount: row._count.userRoles,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

@Injectable()
export class PrismaRoleRepository extends RoleRepository {
  constructor(@Inject(TransactionHost) private readonly txHost: PrismaTransactionHost) {
    super();
  }

  async findPage(page: number, limit: number): Promise<Paginated<Role>> {
    const { role } = this.txHost.tx;
    const result = await paginate(
      page,
      limit,
      (args) => role.findMany({ include: ROLE_WITH_PERMISSIONS, orderBy: [{ name: 'asc' }], ...args }),
      () => role.count(),
    );
    return { ...result, data: result.data.map(toModel) };
  }

  async findById(id: string, options?: { lockForUpdate?: boolean }): Promise<Role | null> {
    const { tx } = this.txHost;
    // UUID hợp lệ đã qua ParseUUIDPipe nên `::uuid` không lỗi cast; dòng không tồn tại → không khoá gì.
    if (options?.lockForUpdate) await tx.$queryRaw`SELECT id FROM roles WHERE id = ${id}::uuid FOR UPDATE`;
    const row = await tx.role.findUnique({ where: { id }, include: ROLE_WITH_PERMISSIONS });
    return row ? toModel(row) : null;
  }

  async nameTaken(name: string, exceptId?: string): Promise<boolean> {
    const clash = await this.txHost.tx.role.findFirst({
      where: { name: { equals: name, mode: 'insensitive' }, ...(exceptId && { id: { not: exceptId } }) },
      select: { id: true },
    });
    return clash !== null;
  }

  async create(role: NewRole): Promise<Role> {
    try {
      const row = await this.txHost.tx.role.create({
        data: {
          name: role.name,
          description: role.description,
          permissions: { createMany: { data: role.permissions.map((permission) => ({ permission })) } },
        },
        include: ROLE_WITH_PERMISSIONS,
      });
      return toModel(row);
    } catch (error) {
      if (violatedUniqueIndex(error) === 'roles_name_key' || isUniqueViolation(error, 'name'))
        throw new ConflictError(ROLE_NAME_IN_USE);
      throw error;
    }
  }

  async update(id: string, changes: RoleChanges): Promise<void> {
    try {
      await this.txHost.tx.role.update({ where: { id }, data: changes });
    } catch (error) {
      if (violatedUniqueIndex(error) === 'roles_name_key' || isUniqueViolation(error, 'name'))
        throw new ConflictError(ROLE_NAME_IN_USE);
      throw error;
    }
  }

  async replacePermissions(id: string, permissions: string[]): Promise<void> {
    const { rolePermission } = this.txHost.tx;
    await rolePermission.deleteMany({ where: { roleId: id } });
    await rolePermission.createMany({ data: permissions.map((permission) => ({ roleId: id, permission })) });
  }

  async delete(id: string): Promise<void> {
    await this.txHost.tx.role.delete({ where: { id } });
  }

  async findHolderIds(roleId: string): Promise<string[]> {
    const holders = await this.txHost.tx.userRole.findMany({ where: { roleId }, select: { userId: true } });
    return holders.map((h) => h.userId);
  }

  async hasOtherHolder(roleId: string, exceptUserId: string, options?: { activeOnly?: boolean }): Promise<boolean> {
    const other = await this.txHost.tx.userRole.findFirst({
      where: { roleId, userId: { not: exceptUserId }, ...(options?.activeOnly && { user: { status: 'ACTIVE' } }) },
    });
    return other !== null;
  }

  async holdsAdminRole(userId: string): Promise<boolean> {
    const held = await this.txHost.tx.userRole.findFirst({
      where: { userId, role: { name: ADMIN_ROLE_NAME, isSystem: true } },
      select: { userId: true },
    });
    return held !== null;
  }

  async findInternalAccount(id: string, options?: { lockForUpdate?: boolean }): Promise<InternalAccountRef | null> {
    const { tx } = this.txHost;
    if (options?.lockForUpdate) await tx.$queryRaw`SELECT id FROM users WHERE id = ${id}::uuid FOR UPDATE`;
    return tx.user.findFirst({ where: { id, role: { in: ['STAFF', 'ADMIN'] } }, select: { id: true, status: true } });
  }

  async findGrantedRoles(userId: string): Promise<GrantedRole[]> {
    const rows = await this.txHost.tx.userRole.findMany({
      where: { userId },
      select: { role: { select: { name: true, isSystem: true, permissions: { select: { permission: true } } } } },
    });
    return rows.map(({ role }) => ({
      name: role.name,
      isSystem: role.isSystem,
      permissions: role.permissions.map((p) => p.permission),
    }));
  }

  async findHeldRoles(userId: string): Promise<RoleSummary[]> {
    const rows = await this.txHost.tx.userRole.findMany({
      where: { userId },
      select: { role: { select: { id: true, name: true, isSystem: true } } },
    });
    return rows.map((r) => r.role).sort((a, b) => a.name.localeCompare(b.name));
  }

  async assign(userId: string, roleId: string): Promise<void> {
    await this.txHost.tx.userRole.create({ data: { userId, roleId } });
  }

  async unassign(userId: string, roleId: string): Promise<void> {
    await this.txHost.tx.userRole.delete({ where: { userId_roleId: { userId, roleId } } });
  }

  async endSessions(userIds: string[]): Promise<void> {
    if (userIds.length === 0) return;
    await this.txHost.tx.user.updateMany({
      where: { id: { in: userIds } },
      data: { sessionVersion: { increment: 1 } },
    });
  }
}
