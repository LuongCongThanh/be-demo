import { Inject, Injectable } from '@nestjs/common';
import { TransactionHost } from '@nestjs-cls/transactional';
import type { Prisma } from '#src/generated/prisma/client.js';
import { ConflictError } from '#src/common/errors/business-errors.js';
import { NEWEST_FIRST, paginate, type Paginated } from '#src/common/pagination/paginate.js';
import type { PrismaTransactionHost } from '#src/infrastructure/database/cls-transaction-runner.js';
import { isUniqueViolation, violatedUniqueIndex } from '#src/infrastructure/database/prisma-error.util.js';
import { StaffAccountRepository } from '#src/modules/identity/internal-account/application/ports/staff-account.repository.js';
import { EMAIL_IN_USE_MESSAGE } from '#src/modules/identity/internal-account/domain/staff-account-rules.js';
import type {
  AccountStatus,
  InternalAccount,
  NewInternalAccount,
  StaffAccount,
} from '#src/modules/identity/internal-account/domain/staff-account.model.js';

/** Mọi response Staff kèm Vai trò được gán (sắp theo tên) để CMS không phải gọi thêm request mỗi dòng. */
const WITH_ROLES = {
  userRoles: {
    select: { role: { select: { id: true, name: true, isSystem: true } } },
    orderBy: { role: { name: 'asc' } },
  },
} satisfies Prisma.UserInclude;
type StaffRow = Prisma.UserGetPayload<{ include: typeof WITH_ROLES }>;

function toModel(user: StaffRow): StaffAccount {
  return {
    id: user.id,
    email: user.email,
    fullName: user.fullName,
    status: user.status,
    roles: user.userRoles.map(({ role }) => role),
    createdAt: user.createdAt,
    updatedAt: user.updatedAt,
  };
}

@Injectable()
export class PrismaStaffAccountRepository extends StaffAccountRepository {
  constructor(@Inject(TransactionHost) private readonly txHost: PrismaTransactionHost) {
    super();
  }

  async emailExists(email: string): Promise<boolean> {
    const existing = await this.txHost.tx.user.findUnique({ where: { email }, select: { id: true } });
    return existing !== null;
  }

  async lockAdminRole(): Promise<void> {
    await this.txHost.tx.$queryRaw`SELECT id FROM roles WHERE name = 'Admin' AND is_system = true FOR UPDATE`;
  }

  async hasActiveAdmin(): Promise<boolean> {
    const admin = await this.txHost.tx.userRole.findFirst({
      where: { role: { name: 'Admin', isSystem: true }, user: { status: 'ACTIVE' } },
      select: { userId: true },
    });
    return admin !== null;
  }

  async create(account: NewInternalAccount): Promise<InternalAccount> {
    try {
      const user = await this.txHost.tx.user.create({
        data: {
          email: account.email,
          passwordHash: account.passwordHash,
          fullName: account.fullName,
          // Tài khoản nội bộ không có số điện thoại (cột NN dành cho khách) —
          // placeholder cố định giống admin bootstrap trong seed.
          phone: '0000000000',
          role: account.role,
          status: 'ACTIVE',
          // Tài khoản do Admin/hệ thống tạo, không qua bước xác thực email.
          emailVerifiedAt: new Date(),
          // Quyền đến từ Vai trò hệ thống cùng tên loại tài khoản (Staff / Admin), không từ cột `role`.
          userRoles: { create: { role: { connect: { name: account.role === 'ADMIN' ? 'Admin' : 'Staff' } } } },
        },
      });
      return { id: user.id, email: user.email, fullName: user.fullName, role: account.role };
    } catch (error) {
      if (violatedUniqueIndex(error) === 'users_email_key' || isUniqueViolation(error, 'email'))
        throw new ConflictError(EMAIL_IN_USE_MESSAGE);
      throw error;
    }
  }

  async findStaffPage(page: number, limit: number): Promise<Paginated<StaffAccount>> {
    const { user } = this.txHost.tx;
    const where: Prisma.UserWhereInput = { role: 'STAFF' };
    const result = await paginate(
      page,
      limit,
      (args) => user.findMany({ where, orderBy: [...NEWEST_FIRST], include: WITH_ROLES, ...args }),
      () => user.count({ where }),
    );
    return { ...result, data: result.data.map(toModel) };
  }

  async findStaff(id: string, options?: { lockForUpdate?: boolean }): Promise<StaffAccount | null> {
    const { tx } = this.txHost;
    if (options?.lockForUpdate) await tx.$queryRaw`SELECT id FROM users WHERE id = ${id}::uuid FOR UPDATE`;
    const user = await tx.user.findFirst({ where: { id, role: 'STAFF' }, include: WITH_ROLES });
    return user ? toModel(user) : null;
  }

  async updateName(id: string, fullName: string): Promise<StaffAccount> {
    const user = await this.txHost.tx.user.update({ where: { id }, data: { fullName }, include: WITH_ROLES });
    return toModel(user);
  }

  async updateStatus(id: string, status: AccountStatus): Promise<StaffAccount> {
    const { user, refreshToken } = this.txHost.tx;
    const disabling = status === 'DISABLED';
    const updated = await user.update({
      where: { id },
      data: { status, ...(disabling && { sessionVersion: { increment: 1 } }) },
      include: WITH_ROLES,
    });
    if (disabling) {
      await refreshToken.updateMany({ where: { userId: id, revokedAt: null }, data: { revokedAt: new Date() } });
    }
    return toModel(updated);
  }
}
