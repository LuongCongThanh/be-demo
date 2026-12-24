import { Injectable } from '@nestjs/common';
import { ConflictError, NotFoundError } from '#src/common/errors/business-errors.js';
import { AuditLog } from '#src/infrastructure/audit/audit-log.port.js';
import { TransactionRunner } from '#src/infrastructure/database/transaction-runner.port.js';
import { FulfillmentService } from '#src/modules/fulfillment/services/fulfillment.service.js';
import { AdminOrdersService, ORDER_NOT_FOUND } from '#src/modules/checkout/services/admin-orders.service.js';
import { AdminOrderRepository } from '#src/modules/checkout/services/contracts/admin-order.repository.js';
import type { AdminOrderDetail } from '#src/modules/checkout/models/admin-order.model.js';
import { PaymentMethod } from '#src/modules/checkout/models/checkout.model.js';
import { t10From } from '#src/modules/checkout/models/order-transitions.js';

/**
 * Staff bàn giao đơn ĐANG ĐÓNG GÓI cho GHN (fulfillment.md §5.1): khoá đơn, ghi Vận đơn `creating` và sự kiện outbox
 * trong một giao dịch; đơn vẫn `PACKING`. Worker gọi GHN rồi chuyển T10 (`HandoverCompletionService`).
 */
@Injectable()
export class OrderHandoverService {
  constructor(
    private readonly orders: AdminOrderRepository,
    private readonly fulfillment: FulfillmentService,
    private readonly auditLog: AuditLog,
    private readonly transactionRunner: TransactionRunner,
    private readonly reads: AdminOrdersService,
  ) {}

  async handOver(orderId: string, actorUserId: string): Promise<AdminOrderDetail> {
    await this.transactionRunner.run(async () => {
      const order = await this.orders.lockById(orderId);
      const source = order ? await this.orders.findShipmentSource(orderId) : null;
      if (!order || !source) throw new NotFoundError(ORDER_NOT_FOUND);
      if (!t10From(order)) {
        throw new ConflictError(`Order cannot be handed over from ${order.status}`, { code: 'invalid_transition' });
      }
      // BR-SHP-07: đơn COD thu Tổng tiền khi giao; đơn đã thanh toán online không thu gì.
      const codAmount = order.paymentMethod === PaymentMethod.COD ? BigInt(source.total) : 0n;
      await this.fulfillment.requestHandover({ orderId, codAmount, actorUserId });
      await this.auditLog.record({
        actorUserId,
        action: 'order.hand-over',
        entityType: 'order',
        entityId: orderId,
        before: { status: order.status },
        after: { status: order.status },
      });
    });
    return this.reads.get(orderId, { canManage: true });
  }
}
