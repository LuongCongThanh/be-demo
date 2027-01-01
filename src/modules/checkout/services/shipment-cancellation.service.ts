import { Injectable, Logger, type OnModuleInit } from '@nestjs/common';
import { TransactionRunner } from '#src/infrastructure/database/transaction-runner.port.js';
import { OutboxConsumers, type OutboxConsumer, type OutboxEvent } from '#src/infrastructure/outbox/outbox-consumer.port.js';
import { FulfillmentService } from '#src/modules/fulfillment/services/fulfillment.service.js';
import { AdminOrderRepository } from '#src/modules/checkout/services/contracts/admin-order.repository.js';
import { OrderFlagRepository } from '#src/modules/checkout/services/contracts/order-flag.repository.js';
import { ORDER_CANCELLED_EVENT } from '#src/modules/checkout/models/order-event.model.js';
import { GHN_CANCEL_REFUSED, OrderFlagType } from '#src/modules/checkout/models/order-flag.model.js';

/**
 * Worker yêu cầu GHN huỷ Vận đơn của đơn đã huỷ khi Đang giao (T14, fulfillment.md §3). Chạy lại được: Vận đơn đã huỷ thì
 * không gọi GHN nữa; GHN lỗi tạm thời thì lỗi được ném lại để outbox thử lại. GHN không cho huỷ thì hàng có thể vẫn được
 * giao cho đơn đã huỷ, nên gắn Cờ để Staff liên hệ GHN.
 */
@Injectable()
export class ShipmentCancellationService implements OutboxConsumer, OnModuleInit {
  readonly type = ORDER_CANCELLED_EVENT;
  readonly sideEffect = 'cancel-ghn-shipment';
  private readonly logger = new Logger(ShipmentCancellationService.name);

  constructor(
    private readonly consumers: OutboxConsumers,
    private readonly fulfillment: FulfillmentService,
    private readonly orders: AdminOrderRepository,
    private readonly flags: OrderFlagRepository,
    private readonly transactionRunner: TransactionRunner,
  ) {}

  onModuleInit(): void {
    this.consumers.register(this);
  }

  async handle(event: OutboxEvent): Promise<void> {
    const orderId = event.aggregateId;
    if (await this.fulfillment.cancelShipment(orderId)) return;
    await this.transactionRunner.run(async () => {
      await this.orders.lockById(orderId);
      if (await this.flags.hasOpen(orderId, OrderFlagType.SHIPMENT_EXCEPTION)) return;
      await this.flags.add({ orderId, type: OrderFlagType.SHIPMENT_EXCEPTION, details: { reason: GHN_CANCEL_REFUSED } });
    });
    this.logger.warn(`GHN did not cancel the shipment of cancelled order ${orderId}`);
  }
}
