import { Injectable, Logger, type OnModuleInit } from '@nestjs/common';
import { Clock } from '#src/infrastructure/clock/clock.port.js';
import { TransactionRunner } from '#src/infrastructure/database/transaction-runner.port.js';
import { RecurringJobs } from '#src/infrastructure/queue/recurring-job.port.js';
import { AdminOrderRepository } from '#src/modules/checkout/services/contracts/admin-order.repository.js';
import { OrderStatus } from '#src/modules/checkout/models/checkout.model.js';
import { findTransition, returnWindowClosedFor } from '#src/modules/checkout/models/order-transitions.js';

export const COMPLETE_DELIVERED_ORDERS_JOB = 'checkout.complete-delivered-orders';
const COMPLETE_EVERY_MS = 60 * 60_000;
/** Mỗi lượt chạy tối đa bấy nhiêu đơn; phần còn lại chờ lượt sau. */
const BATCH_SIZE = 500;

/**
 * T13 mỗi giờ trong worker (business/05 §5): đơn Đã giao đủ 7 × 24 giờ thành Hoàn tất, `completed_at` là thời điểm chốt
 * Doanh thu (BR-REV-01). Mỗi đơn một giao dịch có khoá, nên hai lượt chạy chồng không chuyển hai lần và một đơn lỗi không
 * chặn đơn khác. Chưa có Đổi trả nào để kiểm: Ticket 34 tạo bảng `returns` và thêm guard `hasOpen` vào `complete`.
 */
@Injectable()
export class OrderCompletionService implements OnModuleInit {
  private readonly logger = new Logger(OrderCompletionService.name);

  constructor(
    private readonly recurring: RecurringJobs,
    private readonly orders: AdminOrderRepository,
    private readonly transactionRunner: TransactionRunner,
    private readonly clock: Clock,
  ) {}

  onModuleInit(): void {
    this.recurring.register({ name: COMPLETE_DELIVERED_ORDERS_JOB, everyMs: COMPLETE_EVERY_MS, run: () => this.completeDue() });
  }

  async completeDue(): Promise<void> {
    const now = this.clock.now();
    for (const orderId of await this.orders.findDeliveredBy(returnWindowClosedFor(now), BATCH_SIZE)) {
      try {
        await this.complete(orderId, now);
      } catch (error) {
        this.logger.error(`order_completion_failed: order ${orderId}: ${error instanceof Error ? error.message : String(error)}`);
      }
    }
  }

  private complete(orderId: string, completedAt: Date): Promise<void> {
    return this.transactionRunner.run(async () => {
      const order = await this.orders.lockById(orderId);
      const transition =
        order && findTransition({ from: order.status, to: OrderStatus.COMPLETED, actor: 'SYSTEM', paymentMethod: order.paymentMethod });
      // Lượt chạy khác đã chuyển đơn này.
      if (!transition || !(await this.orders.updateStatusIf(orderId, transition.from, transition.to, { completedAt }))) return;
      await this.orders.addStatusChange({
        orderId,
        fromStatus: transition.from,
        toStatus: transition.to,
        transition: transition.id,
        actorType: 'SYSTEM',
        actorUserId: null,
        reason: null,
      });
    });
  }
}
