import { Injectable, Logger, type OnModuleInit } from '@nestjs/common';
import { TransactionRunner } from '#src/infrastructure/database/transaction-runner.port.js';
import { RecurringJobs } from '#src/infrastructure/queue/recurring-job.port.js';
import { FulfillmentService, type DueShipmentEvent } from '#src/modules/fulfillment/services/fulfillment.service.js';
import { PaymentService } from '#src/modules/payment/services/payment.service.js';
import { AdminOrderRepository } from '#src/modules/checkout/services/contracts/admin-order.repository.js';
import { OrderFlagRepository } from '#src/modules/checkout/services/contracts/order-flag.repository.js';
import type { LockedOrder } from '#src/modules/checkout/models/buyer-order.model.js';
import { PaymentMethod } from '#src/modules/checkout/models/checkout.model.js';
import { OrderFlagType } from '#src/modules/checkout/models/order-flag.model.js';
import type { OrderTransition } from '#src/modules/checkout/models/order-transitions.js';
import { decideShipmentOutcome } from '#src/modules/checkout/models/shipment-outcome.js';

export const APPLY_SHIPMENT_EVENTS_JOB = 'checkout.apply-shipment-events';
const APPLY_EVERY_MS = 60_000;
/** Mỗi lượt chạy tối đa bấy nhiêu sự kiện; phần còn lại chờ lượt sau. */
const BATCH_SIZE = 100;

/**
 * Áp dụng sự kiện GHN `fulfillment` đã lưu vào Đơn hàng (fulfillment §5.2, spec 128 Q3): T11, T12, Cờ `shipment_exception`.
 * Mỗi sự kiện một giao dịch, khoá đơn, đánh dấu đã áp dụng trước khi đổi: hai lượt chạy song song không áp dụng hai lần.
 * Tới sớm hoặc lỗi → hẹn thử lại; hết lượt thì log lỗi cố định để cảnh báo (08-operations §4).
 */
@Injectable()
export class ShipmentEventApplicationService implements OnModuleInit {
  private readonly logger = new Logger(ShipmentEventApplicationService.name);

  constructor(
    private readonly recurring: RecurringJobs,
    private readonly orders: AdminOrderRepository,
    private readonly flags: OrderFlagRepository,
    private readonly fulfillment: FulfillmentService,
    private readonly payments: PaymentService,
    private readonly transactionRunner: TransactionRunner,
  ) {}

  onModuleInit(): void {
    this.recurring.register({ name: APPLY_SHIPMENT_EVENTS_JOB, everyMs: APPLY_EVERY_MS, run: () => this.applyDue() });
  }

  async applyDue(): Promise<void> {
    for (const event of await this.fulfillment.findDueShipmentEvents(BATCH_SIZE)) {
      try {
        if ((await this.apply(event)) === 'wait') await this.retryLater(event, 'order is not SHIPPING yet');
      } catch (error) {
        await this.retryLater(event, error instanceof Error ? error.message : String(error));
      }
    }
  }

  private apply(event: DueShipmentEvent): Promise<'applied' | 'wait'> {
    return this.transactionRunner.run(async () => {
      const order = await this.orders.lockById(event.orderId);
      if (!order) throw new Error(`Order ${event.orderId} does not exist`);
      const decision = decideShipmentOutcome(order, event.outcome);
      if (decision.action === 'wait') return 'wait';
      if (!(await this.fulfillment.settleShipmentEvent(event.id))) return 'applied';
      if (decision.action === 'transition') await this.transition(order, decision.transition, event.occurredAt);
      if (decision.action === 'flag') await this.flag(order.id, event.ghnStatus);
      if (decision.action === 'skip' && decision.reason === 'contradiction') {
        this.logger.warn(`GHN status ${event.ghnStatus} contradicts order ${order.id} in ${order.status}; skipped`);
      }
      return 'applied';
    });
  }

  /**
   * T11 ghi `delivered_at` = lúc GHN báo đã giao (không phải lúc áp dụng: sự kiện thử lại hay Đối soát bắt được có thể
   * trễ tới 24 giờ, mà T13 tính 7 ngày từ cột này) và đã thu COD; T12 huỷ Khoản thu COD. Đơn online T12 chưa Hoàn tiền
   * (Ticket 106).
   */
  private async transition(order: LockedOrder, transition: OrderTransition, ghnTime: Date): Promise<void> {
    const delivered = transition.id === 'T11';
    const changes = delivered ? { deliveredAt: ghnTime } : undefined;
    if (!(await this.orders.updateStatusIf(order.id, transition.from, transition.to, changes))) return;
    await this.orders.addStatusChange({
      orderId: order.id,
      fromStatus: transition.from,
      toStatus: transition.to,
      transition: transition.id,
      actorType: 'SYSTEM',
      actorUserId: null,
      reason: null,
    });
    if (order.paymentMethod !== PaymentMethod.COD) return;
    if (delivered) await this.payments.markCodCollected(order.id);
    else await this.payments.cancelCodReceivable(order.id);
  }

  /** Một Cờ mở mỗi đơn (spec 128 Q13); đơn giữ `SHIPPING` để Staff chọn T14 (Ticket 33). */
  private async flag(orderId: string, ghnStatus: string): Promise<void> {
    if (await this.flags.hasOpen(orderId, OrderFlagType.SHIPMENT_EXCEPTION)) return;
    await this.flags.add({ orderId, type: OrderFlagType.SHIPMENT_EXCEPTION, details: { ghnStatus } });
    this.logger.log(`Order ${orderId} flagged: GHN status ${ghnStatus}`);
  }

  private async retryLater(event: DueShipmentEvent, reason: string): Promise<void> {
    if (await this.fulfillment.retryShipmentEventLater(event)) return;
    this.logger.error(`shipment_event_apply_gave_up: GHN ${event.ghnStatus} event ${event.id} for order ${event.orderId}: ${reason}`);
  }
}
