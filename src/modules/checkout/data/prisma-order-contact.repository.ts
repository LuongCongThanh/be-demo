import { Inject, Injectable } from '@nestjs/common';
import { TransactionHost } from '@nestjs-cls/transactional';
import type { PrismaTransactionHost } from '#src/infrastructure/database/cls-transaction-runner.js';
import { OrderContactRepository } from '#src/modules/checkout/services/contracts/order-contact.repository.js';
import type { LockedOrderContact, OrderContactPatch } from '#src/modules/checkout/models/order-contact.model.js';

@Injectable()
export class PrismaOrderContactRepository extends OrderContactRepository {
  constructor(@Inject(TransactionHost) private readonly txHost: PrismaTransactionHost) {
    super();
  }

  async lock(orderId: string): Promise<LockedOrderContact | null> {
    if (!this.txHost.isTransactionActive()) {
      throw new Error('lock requires an active transaction: call it inside TransactionRunner.run()');
    }
    const rows = await this.txHost.tx.$queryRaw<LockedOrderContact[]>`
      SELECT status, contact_name AS "contactName", contact_phone AS "contactPhone", shipping_address AS "shippingAddress"
      FROM orders WHERE id = ${orderId}::uuid FOR UPDATE`;
    return rows[0] ?? null;
  }

  async update(orderId: string, changes: OrderContactPatch): Promise<void> {
    await this.txHost.tx.order.update({ where: { id: orderId }, data: changes });
  }
}
