import { Injectable } from '@nestjs/common';
import { ConflictError, NotFoundError } from '#src/common/errors/business-errors.js';
import { AuditLog } from '#src/infrastructure/audit/audit-log.port.js';
import { Clock } from '#src/infrastructure/clock/clock.port.js';
import { TransactionRunner } from '#src/infrastructure/database/transaction-runner.port.js';
import { InventoryService } from '#src/modules/inventory/services/inventory.service.js';
import { AdminOrdersService, ORDER_NOT_FOUND } from '#src/modules/checkout/services/admin-orders.service.js';
import { OrderFlagRepository } from '#src/modules/checkout/services/contracts/order-flag.repository.js';
import { OrderSnapshotRepository } from '#src/modules/checkout/services/contracts/order-snapshot.repository.js';
import type { AdminOrderDetail } from '#src/modules/checkout/models/admin-order.model.js';
import { OrderFlagType } from '#src/modules/checkout/models/order-flag.model.js';
import { isAwaitingRestock } from '#src/modules/checkout/models/order-snapshot.model.js';

/**
 * Quản lý shop xác nhận hàng của đơn Hoàn hàng, hoặc đơn T14 chưa rời Kho, đã về Kho (US-607, BR-INV-08): cộng lại Tồn kho
 * đúng một lần, không đổi trạng thái đơn. Đơn T14 mà GHN không cho huỷ Vận đơn có lại Cờ sự cố: hàng có thể đang ở GHN, nên
 * Staff phải làm rõ và gỡ Cờ trước.
 */
@Injectable()
export class OrderRestockService {
  constructor(
    private readonly orders: OrderSnapshotRepository,
    private readonly flags: OrderFlagRepository,
    private readonly inventory: InventoryService,
    private readonly auditLog: AuditLog,
    private readonly transactionRunner: TransactionRunner,
    private readonly clock: Clock,
    private readonly reads: AdminOrdersService,
  ) {}

  async restock(orderId: string, actorUserId: string): Promise<AdminOrderDetail> {
    await this.transactionRunner.run(async () => {
      const order = await this.orders.lock(orderId);
      if (!order) throw new NotFoundError(ORDER_NOT_FOUND);
      if (order.status === 'CANCELLED' && isAwaitingRestock(order) && (await this.flags.hasOpen(orderId, OrderFlagType.SHIPMENT_EXCEPTION))) {
        throw new ConflictError('GHN may still hold the goods: resolve the shipment exception first', { code: 'shipment_exception_open' });
      }
      const restockedAt = this.clock.now();
      if (!isAwaitingRestock(order) || !(await this.orders.markRestocked(orderId, restockedAt))) {
        throw new ConflictError('Order has no goods waiting to go back to stock', { code: 'restock_not_awaited' });
      }
      await this.inventory.restockReturned(
        { orderId },
        order.items.map(({ variantId, quantity }) => ({ variantId, quantity })),
        actorUserId,
      );
      await this.auditLog.record({
        actorUserId,
        action: 'order.restock',
        entityType: 'order',
        entityId: orderId,
        before: { restockedAt: null },
        after: { restockedAt: restockedAt.toISOString() },
      });
    });
    return this.reads.get(orderId, { canManage: true });
  }
}
