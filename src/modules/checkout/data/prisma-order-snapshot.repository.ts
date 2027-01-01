import { Inject, Injectable } from '@nestjs/common';
import { TransactionHost } from '@nestjs-cls/transactional';
import type { Prisma } from '#src/generated/prisma/client.js';
import type { PrismaTransactionHost } from '#src/infrastructure/database/cls-transaction-runner.js';
import { OrderSnapshotRepository } from '#src/modules/checkout/services/contracts/order-snapshot.repository.js';
import type { OrderSnapshot } from '#src/modules/checkout/models/order-snapshot.model.js';

const SNAPSHOT_SELECT = {
  id: true,
  orderNumber: true,
  status: true,
  total: true,
  deliveredAt: true,
  goodsAtCancel: true,
  restockedAt: true,
  items: {
    orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
    select: { id: true, variantId: true, listPrice: true, unitPrice: true, quantity: true, voucherDiscount: true },
  },
} satisfies Prisma.OrderSelect;

@Injectable()
export class PrismaOrderSnapshotRepository extends OrderSnapshotRepository {
  constructor(@Inject(TransactionHost) private readonly txHost: PrismaTransactionHost) {
    super();
  }

  async lock(orderId: string): Promise<OrderSnapshot | null> {
    if (!this.txHost.isTransactionActive()) {
      throw new Error('lock requires an active transaction: call it inside TransactionRunner.run()');
    }
    await this.txHost.tx.$queryRaw`SELECT id FROM orders WHERE id = ${orderId}::uuid FOR UPDATE`;
    return this.find(orderId);
  }

  find(orderId: string): Promise<OrderSnapshot | null> {
    return this.txHost.tx.order.findUnique({ where: { id: orderId }, select: SNAPSHOT_SELECT });
  }

  async orderNumbersOf(orderIds: string[]): Promise<Map<string, string>> {
    if (orderIds.length === 0) return new Map();
    const rows = await this.txHost.tx.order.findMany({ where: { id: { in: orderIds } }, select: { id: true, orderNumber: true } });
    return new Map(rows.map(({ id, orderNumber }) => [id, orderNumber]));
  }

  async markRestocked(orderId: string, restockedAt: Date): Promise<boolean> {
    const { count } = await this.txHost.tx.order.updateMany({ where: { id: orderId, restockedAt: null }, data: { restockedAt } });
    return count === 1;
  }
}
