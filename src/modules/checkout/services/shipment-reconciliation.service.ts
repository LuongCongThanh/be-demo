import { Injectable, type OnModuleInit } from '@nestjs/common';
import { Clock } from '#src/infrastructure/clock/clock.port.js';
import { RecurringJobs } from '#src/infrastructure/queue/recurring-job.port.js';
import { FulfillmentService } from '#src/modules/fulfillment/services/fulfillment.service.js';
import { AdminOrderRepository } from '#src/modules/checkout/services/contracts/admin-order.repository.js';
import { HandoverCompletionService } from '#src/modules/checkout/services/handover-completion.service.js';

export const RECONCILE_SHIPMENTS_JOB = 'checkout.reconcile-shipments';
const RECONCILE_EVERY_MS = 15 * 60_000;
/** Vận đơn tra mỗi lượt; phần còn lại tới lượt sau. */
const BATCH_SIZE = 200;
/**
 * Thời gian tối đa một lượt bắt đầu tra GHN: job chạy trên hàng đợi outbox (một job một lúc), nên lượt dài giữ chân
 * bàn giao. 60 giây đủ cho cả lô khi GHN trả lời bình thường; GHN chậm thì phần còn lại tới lượt sau.
 */
export const RECONCILE_RUN_BUDGET_MS = 60_000;
const GIVEN_UP_ERROR = 'GHN has no order for it 24 hours after the last attempt';

/**
 * Đối soát GHN mỗi 15 phút trong worker (fulfillment §10.1, spec 128 AC03). `fulfillment` tra GHN và lưu trạng thái thành
 * sự kiện (job áp dụng sự kiện đổi đơn); phần đây chốt Vận đơn `creation_unknown` vì cần Mã đơn và T10 của `checkout`.
 */
@Injectable()
export class ShipmentReconciliationService implements OnModuleInit {
  constructor(
    private readonly recurring: RecurringJobs,
    private readonly orders: AdminOrderRepository,
    private readonly fulfillment: FulfillmentService,
    private readonly handover: HandoverCompletionService,
    private readonly clock: Clock,
  ) {}

  onModuleInit(): void {
    this.recurring.register({ name: RECONCILE_SHIPMENTS_JOB, everyMs: RECONCILE_EVERY_MS, run: () => this.reconcile() });
  }

  async reconcile(): Promise<void> {
    const deadline = new Date(this.clock.now().getTime() + RECONCILE_RUN_BUDGET_MS);
    const { accessDenied, unknownCreations } = await this.fulfillment.pollShipments(BATCH_SIZE, deadline);
    if (accessDenied) return;
    for (const shipment of unknownCreations) {
      if (this.clock.now() >= deadline) return;
      const source = await this.orders.findShipmentSource(shipment.orderId);
      if (!source) continue;
      const result = await this.fulfillment.resolveUnknownCreation(shipment, source.orderNumber);
      if (result === 'access_denied') return;
      if (result === 'created') await this.handover.completeCreatedShipment(shipment.orderId);
      if (result === 'given_up') await this.handover.recordFailure(shipment.orderId, GIVEN_UP_ERROR);
    }
  }
}
