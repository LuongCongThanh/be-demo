import { Inject, Injectable } from '@nestjs/common';
import { TransactionHost } from '@nestjs-cls/transactional';
import type { PrismaTransactionHost } from '#src/infrastructure/database/cls-transaction-runner.js';
import { AccountDisablementRepository, type NewAccountDisablement } from '#src/modules/auth/services/contracts/account-disablement.repository.js';

@Injectable()
export class PrismaAccountDisablementRepository extends AccountDisablementRepository {
  constructor(@Inject(TransactionHost) private readonly txHost: PrismaTransactionHost) {
    super();
  }

  async record(disablement: NewAccountDisablement): Promise<void> {
    await this.txHost.tx.accountDisablement.create({ data: disablement });
  }
}
