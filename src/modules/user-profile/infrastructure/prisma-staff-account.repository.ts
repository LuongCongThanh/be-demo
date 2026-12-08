import { Inject, Injectable } from '@nestjs/common';
import { TransactionHost } from '@nestjs-cls/transactional';
import type { Prisma } from '#src/generated/prisma/client.js';
import { NEWEST_FIRST, paginate, type Paginated } from '#src/common/pagination/paginate.js';
import type { PrismaTransactionHost } from '#src/infrastructure/database/cls-transaction-runner.js';
import { StaffAccountRepository } from '#src/modules/user-profile/application/ports/staff-account.repository.js';
import type { StaffAccount } from '#src/modules/user-profile/domain/staff-account.model.js';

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
}
