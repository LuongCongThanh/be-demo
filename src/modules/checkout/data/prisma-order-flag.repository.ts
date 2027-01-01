import { Inject, Injectable } from '@nestjs/common';
import { TransactionHost } from '@nestjs-cls/transactional';
import type { PrismaTransactionHost } from '#src/infrastructure/database/cls-transaction-runner.js';
import { OrderFlagType, type FlagResolution, type NewOrderFlag, type OrderFlagState } from '#src/modules/checkout/models/order-flag.model.js';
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

  findOfOrder(orderId: string, flagId: string): Promise<OrderFlagState | null> {
    return this.txHost.tx.orderFlag.findFirst({ where: { id: flagId, orderId }, select: { id: true, type: true, resolvedAt: true } });
  }

  async resolve(flagId: string, resolution: FlagResolution): Promise<boolean> {
    return (await this.txHost.tx.orderFlag.updateMany({ where: { id: flagId, resolvedAt: null }, data: resolution })).count === 1;
  }

  async resolveOpen(orderId: string, type: OrderFlagType, resolution: FlagResolution): Promise<void> {
    await this.txHost.tx.orderFlag.updateMany({ where: { orderId, type, resolvedAt: null }, data: resolution });
  }

  async countOpenByWard(reason: string): Promise<Map<string, number>> {
    const flagged = await this.txHost.tx.orderFlag.findMany({
      where: { type: OrderFlagType.SHIPMENT_CREATION_FAILED, resolvedAt: null, details: { path: ['reason'], equals: reason } },
      distinct: ['orderId'],
      select: { order: { select: { shippingWardCode: true } } },
    });
    const counts = new Map<string, number>();
    for (const { order } of flagged) counts.set(order.shippingWardCode, (counts.get(order.shippingWardCode) ?? 0) + 1);
    return counts;
  }
}
