import { Inject, Injectable } from '@nestjs/common';
import { TransactionHost } from '@nestjs-cls/transactional';
import { ConflictError } from '#src/common/errors/business-errors.js';
import type { PrismaTransactionHost } from '#src/infrastructure/database/cls-transaction-runner.js';
import { isUniqueViolation, violatedUniqueIndex } from '#src/infrastructure/database/prisma-error.util.js';
import { OrderRepository } from '#src/modules/checkout/services/contracts/order.repository.js';
import type { NewOrder, PlacedOrder } from '#src/modules/checkout/models/checkout.model.js';

@Injectable()
export class PrismaOrderRepository extends OrderRepository {
  constructor(@Inject(TransactionHost) private readonly txHost: PrismaTransactionHost) {
    super();
  }

  async create({ items, ...order }: NewOrder): Promise<PlacedOrder> {
    try {
      return await this.txHost.tx.order.create({
        data: { ...order, items: { create: items } },
        select: {
          id: true,
          orderNumber: true,
          status: true,
          paymentMethod: true,
          subtotal: true,
          discountAmount: true,
          shippingFee: true,
          total: true,
          placedAt: true,
        },
      });
    } catch (error) {
      // Hai request khác Idempotency-Key cùng đặt một Tính thử: request sau chạm unique `quote_id`.
      // Qua driver adapter, P2002 chỉ mang tên index (không có `meta.target`).
      if (violatedUniqueIndex(error) === 'orders_quote_id_key' || isUniqueViolation(error, 'quote_id')) {
        throw new ConflictError('Checkout quote has already been used');
      }
      throw error;
    }
  }
}
