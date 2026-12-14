import { Inject, Injectable } from '@nestjs/common';
import { TransactionHost } from '@nestjs-cls/transactional';
import type { Prisma } from '#src/generated/prisma/client.js';
import { NEWEST_FIRST, paginate, type Paginated } from '#src/common/pagination/paginate.js';
import type { PrismaTransactionHost } from '#src/infrastructure/database/cls-transaction-runner.js';
import { StaffAccountRepository } from '#src/modules/user-profile/services/contracts/staff-account.repository.js';
import type { StaffAccount } from '#src/modules/user-profile/models/staff-account.model.js';

// Chép đúng các cột của StaffAccount: dòng `users` còn mật khẩu và cột khác không được lọt ra.
function toModel(user: StaffAccount): StaffAccount {
  return {
    id: user.id,
    email: user.email,
    fullName: user.fullName,
    status: user.status,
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
      (args) => user.findMany({ where, orderBy: [...NEWEST_FIRST], ...args }),
      () => user.count({ where }),
    );
    return { ...result, data: result.data.map(toModel) };
  }

  async findStaff(id: string, options?: { lockForUpdate?: boolean }): Promise<StaffAccount | null> {
    const { tx } = this.txHost;
    if (options?.lockForUpdate) await tx.$queryRaw`SELECT id FROM users WHERE id = ${id}::uuid FOR UPDATE`;
    const user = await tx.user.findFirst({ where: { id, role: 'STAFF' } });
    return user ? toModel(user) : null;
  }

  async updateName(id: string, fullName: string): Promise<StaffAccount> {
    const user = await this.txHost.tx.user.update({ where: { id }, data: { fullName } });
    return toModel(user);
  }
}
