import { Inject, Injectable } from '@nestjs/common';
import { TransactionHost } from '@nestjs-cls/transactional';
import type { PrismaTransactionHost } from '#src/infrastructure/database/cls-transaction-runner.js';
import type { NewOrderFlag, OrderFlagType } from '#src/modules/checkout/models/order-flag.model.js';
import { OrderFlagRepository } from '#src/modules/checkout/services/contracts/order-flag.repository.js';

@Injectable()
export class PrismaOrderFlagRepository extends OrderFlagRepository {
  constructor(@Inject(TransactionHost) private readonly txHost: PrismaTransactionHost) {
    super();
  }

  async add({ orderId, type, details }: NewOrderFlag): Promise<void> {
    await this.txHost.tx.orderFlag.create({ data: { orderId, type, details } });
  }

  async hasOpen(orderId: string, type: OrderFlagType): Promise<boolean> {
    return (await this.txHost.tx.orderFlag.count({ where: { orderId, type, resolvedAt: null } })) > 0;
  }
}
