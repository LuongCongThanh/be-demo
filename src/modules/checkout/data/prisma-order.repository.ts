import { Inject, Injectable } from '@nestjs/common';
import { TransactionHost } from '@nestjs-cls/transactional';
import { ConflictError } from '#src/common/errors/business-errors.js';
import type { PrismaTransactionHost } from '#src/infrastructure/database/cls-transaction-runner.js';
import { isUniqueViolation, violatedUniqueIndex } from '#src/infrastructure/database/prisma-error.util.js';
import { OrderRepository } from '#src/modules/checkout/services/contracts/order.repository.js';
import type { CreateOrderResult, NewOrder } from '#src/modules/checkout/models/checkout.model.js';

@Injectable()
export class PrismaOrderRepository extends OrderRepository {
  constructor(@Inject(TransactionHost) private readonly txHost: PrismaTransactionHost) {
    super();
  }

  /**
   * Savepoint quanh `INSERT`: lỗi unique huỷ cả giao dịch PostgreSQL, nên trùng `order_number` lùi về savepoint để
   * caller thử Mã đơn khác mà không mất Idempotency-Key và các khoá đã giữ.
   */
  async create({ items, ...order }: NewOrder): Promise<CreateOrderResult> {
    if (!this.txHost.isTransactionActive()) {
      throw new Error('OrderRepository.create requires an active transaction: call it inside TransactionRunner.run()');
    }
    const tx = this.txHost.tx;
    await tx.$executeRaw`SAVEPOINT create_order`;
    try {
      const created = await tx.order.create({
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
      await tx.$executeRaw`RELEASE SAVEPOINT create_order`;
      return { kind: 'created', order: created };
    } catch (error) {
      if (violatedUniqueIndex(error) === 'orders_order_number_key' || isUniqueViolation(error, 'order_number')) {
        await tx.$executeRaw`ROLLBACK TO SAVEPOINT create_order`;
        return { kind: 'duplicate-order-number' };
      }
      // Hai request khác Idempotency-Key cùng đặt một Tính thử: request sau chạm unique `quote_id`.
      // Qua driver adapter, P2002 chỉ mang tên index (không có `meta.target`).
      if (violatedUniqueIndex(error) === 'orders_quote_id_key' || isUniqueViolation(error, 'quote_id')) {
        throw new ConflictError('Checkout quote has already been used');
      }
      throw error;
    }
  }
}
