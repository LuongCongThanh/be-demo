import { Injectable } from '@nestjs/common';
import { ConflictError, NotFoundError } from '#src/common/errors/business-errors.js';
import { AuditLog } from '#src/infrastructure/audit/audit-log.port.js';
import { Clock } from '#src/infrastructure/clock/clock.port.js';
import { TransactionRunner } from '#src/infrastructure/database/transaction-runner.port.js';
import { AdminOrdersService, ORDER_NOT_FOUND } from '#src/modules/checkout/services/admin-orders.service.js';
import { AdminOrderRepository } from '#src/modules/checkout/services/contracts/admin-order.repository.js';
import { OrderFlagRepository } from '#src/modules/checkout/services/contracts/order-flag.repository.js';
import type { AdminOrderDetail } from '#src/modules/checkout/models/admin-order.model.js';

/**
 * Quản lý shop gỡ Cờ khi đã xử lý xong (US-601 AC2): dòng Cờ giữ lại với người và lúc gỡ. Khoá đơn trước nên không chạy
 * chen với T14, vốn chỉ hợp lệ khi Cờ sự cố còn mở.
 */
@Injectable()
export class OrderFlagResolutionService {
  constructor(
    private readonly orders: AdminOrderRepository,
    private readonly flags: OrderFlagRepository,
    private readonly auditLog: AuditLog,
    private readonly transactionRunner: TransactionRunner,
    private readonly clock: Clock,
    private readonly reads: AdminOrdersService,
  ) {}

  async resolve(orderId: string, flagId: string, actorUserId: string): Promise<AdminOrderDetail> {
    await this.transactionRunner.run(async () => {
      if (!(await this.orders.lockById(orderId))) throw new NotFoundError(ORDER_NOT_FOUND);
      const flag = await this.flags.findOfOrder(orderId, flagId);
      if (!flag) throw new NotFoundError('Order flag not found');
      const resolvedAt = this.clock.now();
      if (!(await this.flags.resolve(flagId, { resolvedById: actorUserId, resolvedAt }))) {
        throw new ConflictError('Order flag is already resolved', { code: 'flag_already_resolved' });
      }
      await this.auditLog.record({
        actorUserId,
        action: 'order.flag-resolve',
        entityType: 'order',
        entityId: orderId,
        before: { flagId, type: flag.type, resolvedAt: null },
        after: { flagId, type: flag.type, resolvedAt: resolvedAt.toISOString() },
      });
    });
    return this.reads.get(orderId, { canManage: true });
  }
}
