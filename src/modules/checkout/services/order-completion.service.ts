import { Injectable, Logger, type OnModuleInit } from '@nestjs/common';
import { Clock } from '#src/infrastructure/clock/clock.port.js';
import { TransactionRunner } from '#src/infrastructure/database/transaction-runner.port.js';
import { RecurringJobs } from '#src/infrastructure/queue/recurring-job.port.js';
import { ReturnsRefundsService } from '#src/modules/returns-refunds/services/returns-refunds.service.js';
import { AdminOrderRepository } from '#src/modules/checkout/services/contracts/admin-order.repository.js';
import { OrderStatus } from '#src/modules/checkout/models/checkout.model.js';
import { findTransition, returnWindowClosedFor } from '#src/modules/checkout/models/order-transitions.js';

export const COMPLETE_DELIVERED_ORDERS_JOB = 'checkout.complete-delivered-orders';
const COMPLETE_EVERY_MS = 60 * 60_000;
/** Số đơn đọc mỗi lô; một lượt chạy hết các đơn đến hạn. */
const BATCH_SIZE = 500;

/**
 * T13 mỗi giờ trong worker (business/05 §5): đơn Đã giao đủ 7 × 24 giờ thành Hoàn tất, `completed_at` là thời điểm chốt
 * Doanh thu (BR-REV-01). Mỗi đơn một giao dịch có khoá, nên hai lượt chạy chồng không chuyển hai lần và một đơn lỗi không
 * chặn đơn khác. Đơn còn Đổi trả đang mở giữ `DELIVERED`, kể cả đã quá 7 ngày (§4.4); lượt sau xét lại.
 */
@Injectable()
export class OrderCompletionService implements OnModuleInit {
  private readonly logger = new Logger(OrderCompletionService.name);

  constructor(
    private readonly recurring: RecurringJobs,
    private readonly orders: AdminOrderRepository,
    private readonly returns: ReturnsRefundsService,
    private readonly transactionRunner: TransactionRunner,
    private readonly clock: Clock,
  ) {}

  onModuleInit(): void {
    this.recurring.register({ name: COMPLETE_DELIVERED_ORDERS_JOB, everyMs: COMPLETE_EVERY_MS, run: () => this.completeDue() });
  }

  async completeDue(): Promise<void> {
    const now = this.clock.now();
    // Đơn lượt này chưa chuyển được (còn Đổi trả mở, lỗi): bỏ qua ở lô sau, để chúng không chiếm chỗ của đơn khác.
    const held: string[] = [];
    let batch: string[];
    do {
      batch = await this.orders.findDeliveredBy(returnWindowClosedFor(now), BATCH_SIZE, held);
      for (const orderId of batch) {
        if (!(await this.tryComplete(orderId, now))) held.push(orderId);
      }
    } while (batch.length === BATCH_SIZE);
  }

  private async tryComplete(orderId: string, now: Date): Promise<boolean> {
    try {
      return await this.complete(orderId, now);
    } catch (error) {
      this.logger.error(`order_completion_failed: order ${orderId}: ${error instanceof Error ? error.message : String(error)}`);
      return false;
    }
  }

  /** `true` khi lượt này chuyển đơn. */
  private complete(orderId: string, completedAt: Date): Promise<boolean> {
    return this.transactionRunner.run(async () => {
      const order = await this.orders.lockById(orderId);
      const transition =
        order && findTransition({ from: order.status, to: OrderStatus.COMPLETED, actor: 'SYSTEM', paymentMethod: order.paymentMethod });
      // Lượt chạy khác đã chuyển đơn này.
      if (!transition) return false;
      // Đọc sau khi khoá đơn: ghi nhận Đổi trả cũng khoá đơn, nên không có Đổi trả nào lọt qua giữa hai bước.
      if (await this.returns.hasOpen(orderId)) return false;
      if (!(await this.orders.updateStatusIf(orderId, transition.from, transition.to, { completedAt }))) return false;
      await this.orders.addStatusChange({
        orderId,
        fromStatus: transition.from,
        toStatus: transition.to,
        transition: transition.id,
        actorType: 'SYSTEM',
        actorUserId: null,
        reason: null,
      });
      return true;
    });
  }
}
