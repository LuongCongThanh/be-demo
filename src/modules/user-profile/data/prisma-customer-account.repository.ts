import { Inject, Injectable } from '@nestjs/common';
import { TransactionHost } from '@nestjs-cls/transactional';
import type { Prisma } from '#src/generated/prisma/client.js';
import { NEWEST_FIRST, paginate, type Paginated } from '#src/common/pagination/paginate.js';
import type { PrismaTransactionHost } from '#src/infrastructure/database/cls-transaction-runner.js';
import { CustomerAccountRepository } from '#src/modules/user-profile/services/contracts/customer-account.repository.js';
import type { CustomerAccount, CustomerListFilter } from '#src/modules/user-profile/models/customer-account.model.js';

// Chỉ đọc đúng các cột của CustomerAccount: `passwordHash` và cột khác của `users` không rời DB.
const CUSTOMER_SELECT = { id: true, email: true, fullName: true, phone: true, status: true, createdAt: true } satisfies Prisma.UserSelect;

/** Prisma `contains` không escape wildcard của LIKE: `%`, `_` trong `q` là ký tự thường. */
function escapeLike(value: string): string {
  return value.replace(/[\\%_]/g, (c) => `\\${c}`);
}

function listWhere({ term, status }: CustomerListFilter): Prisma.UserWhereInput {
  return {
    role: 'CUSTOMER',
    ...(status && { status }),
    ...(term?.kind === 'email' && { email: { contains: escapeLike(term.value), mode: 'insensitive' } }),
    ...(term?.kind === 'phone' && { phone: { contains: term.value } }),
  };
}

@Injectable()
export class PrismaCustomerAccountRepository extends CustomerAccountRepository {
  constructor(@Inject(TransactionHost) private readonly txHost: PrismaTransactionHost) {
    super();
  }

  async findCustomerPage(filter: CustomerListFilter, page: number, limit: number): Promise<Paginated<CustomerAccount>> {
    const { user } = this.txHost.tx;
    const where = listWhere(filter);
    const result = await paginate(
      page,
      limit,
      (args) => user.findMany({ where, select: CUSTOMER_SELECT, orderBy: [...NEWEST_FIRST], ...args }),
      () => user.count({ where }),
    );
    return result;
  }

  async findCustomer(id: string, options?: { lockForUpdate?: boolean }): Promise<CustomerAccount | null> {
    const { tx } = this.txHost;
    if (options?.lockForUpdate) await tx.$queryRaw`SELECT id FROM users WHERE id = ${id}::uuid FOR UPDATE`;
    return tx.user.findFirst({ where: { id, role: 'CUSTOMER' }, select: CUSTOMER_SELECT });
  }
}
