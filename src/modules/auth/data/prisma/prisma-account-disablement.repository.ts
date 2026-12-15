import { Inject, Injectable } from '@nestjs/common';
import { TransactionHost } from '@nestjs-cls/transactional';
import type { PrismaTransactionHost } from '#src/infrastructure/database/cls-transaction-runner.js';
import type { AccountDisablementView } from '#src/modules/auth/models/account-disablement.model.js';
import { AccountDisablementRepository, type NewAccountDisablement } from '#src/modules/auth/services/contracts/account-disablement.repository.js';

@Injectable()
export class PrismaAccountDisablementRepository extends AccountDisablementRepository {
  constructor(@Inject(TransactionHost) private readonly txHost: PrismaTransactionHost) {
    super();
  }

  async record(disablement: NewAccountDisablement): Promise<void> {
    await this.txHost.tx.accountDisablement.create({ data: disablement });
  }

  async findLatest(userId: string): Promise<AccountDisablementView | null> {
    const row = await this.txHost.tx.accountDisablement.findFirst({
      where: { userId },
      orderBy: [{ disabledAt: 'desc' }, { id: 'desc' }],
      include: { actor: { select: { id: true, email: true } } },
    });
    return row ? { reason: row.reason, disabledAt: row.disabledAt, disabledBy: row.actor } : null;
  }
}
