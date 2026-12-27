import { Injectable, Logger, type OnModuleInit } from '@nestjs/common';
import { TransactionRunner } from '#src/infrastructure/database/transaction-runner.port.js';
import { OutboxConsumers, type OutboxConsumer, type OutboxEvent } from '#src/infrastructure/outbox/outbox-consumer.port.js';
import { FulfillmentService, HANDOVER_REQUESTED_EVENT } from '#src/modules/fulfillment/services/fulfillment.service.js';
import { InventoryService } from '#src/modules/inventory/services/inventory.service.js';
import { AdminOrderRepository } from '#src/modules/checkout/services/contracts/admin-order.repository.js';
import { OrderFlagRepository } from '#src/modules/checkout/services/contracts/order-flag.repository.js';
import type { OrderShipmentSource } from '#src/modules/checkout/models/admin-order.model.js';
import { OrderStatus } from '#src/modules/checkout/models/checkout.model.js';
import { GHN_WARD_UNMAPPED, OrderFlagType } from '#src/modules/checkout/models/order-flag.model.js';
import { t10From } from '#src/modules/checkout/models/order-transitions.js';

/**
 * Consumer của `fulfillment.handover-requested` trong worker (fulfillment.md §5.1, business/05 §4.5): gọi GHN tạo Vận
 * đơn rồi chuyển T10. Giao at-least-once nên mọi bước idempotent: Vận đơn theo Mã đơn, T10 chỉ từ `PACKING`, mỗi Cờ
 * ghi một lần. Lỗi tạm thời của GHN được ném lại để outbox thử lại.
 */
@Injectable()
export class HandoverCompletionService implements OutboxConsumer, OnModuleInit {
  readonly type = HANDOVER_REQUESTED_EVENT;
  readonly sideEffect = 'create-ghn-shipment';
  private readonly logger = new Logger(HandoverCompletionService.name);

  constructor(
    private readonly consumers: OutboxConsumers,
    private readonly orders: AdminOrderRepository,
    private readonly flags: OrderFlagRepository,
    private readonly fulfillment: FulfillmentService,
    private readonly inventory: InventoryService,
    private readonly transactionRunner: TransactionRunner,
  ) {}

  onModuleInit(): void {
    this.consumers.register(this);
  }

  async handle(event: OutboxEvent): Promise<void> {
    const orderId = event.aggregateId;
    const source = await this.orders.findShipmentSource(orderId);
    if (!source) throw new Error(`Order ${orderId} does not exist`);
    const result = await this.fulfillment.createShipment(toShipmentOrder(source));
    if (result.outcome === 'skipped') return;
    if (result.outcome === 'failed') return this.recordFailure(orderId, result.error, result.wardUnmapped ? GHN_WARD_UNMAPPED : undefined);
    await this.completeCreatedShipment(orderId);
  }

  /**
   * GHN đã tạo Vận đơn (consumer này hoặc Đối soát, Ticket 128): T10. Đơn đã huỷ trong lúc GHN tạo (business/05 §4.5)
   * thì huỷ ở GHN; Cờ đã ghi để Staff theo dõi.
   */
  async completeCreatedShipment(orderId: string): Promise<void> {
    if (await this.ship(orderId)) await this.fulfillment.cancelShipment(orderId);
  }

  /**
   * Vận đơn `creation_failed` và Cờ cùng một giao dịch: chạy lại giữa chừng không mất Cờ, không ghi hai Cờ. `reason` là
   * nguyên nhân hệ thống biết cách xử lý (US-1004).
   */
  recordFailure(orderId: string, error: string, reason?: string): Promise<void> {
    return this.transactionRunner.run(async () => {
      if (!(await this.fulfillment.recordCreationFailure(orderId, error))) return;
      await this.flags.add({ orderId, type: OrderFlagType.SHIPMENT_CREATION_FAILED, details: { error, ...(reason ? { reason } : {}) } });
      this.logger.log(`Shipment creation failed for order ${orderId}`);
    });
  }

  /** T10 và xoá Hàng chờ xuất trong một giao dịch. `true` khi đơn đã huỷ (đã gắn Cờ `shipment_exception`). */
  private ship(orderId: string): Promise<boolean> {
    return this.transactionRunner.run(async () => {
      const order = await this.orders.lockById(orderId);
      if (!order) throw new Error(`Order ${orderId} does not exist`);
      if (order.status === OrderStatus.CANCELLED) {
        if (!(await this.flags.hasOpen(orderId, OrderFlagType.SHIPMENT_EXCEPTION))) {
          await this.flags.add({ orderId, type: OrderFlagType.SHIPMENT_EXCEPTION, details: { reason: 'created_for_cancelled_order' } });
        }
        return true;
      }
      const transition = t10From(order);
      // Không còn `PACKING`: lần chạy trước đã chuyển T10.
      if (!transition || !(await this.orders.updateStatusIf(orderId, transition.from, transition.to))) return false;
      await this.inventory.clearAwaitingDispatch(orderId);
      await this.orders.addStatusChange({
        orderId,
        fromStatus: transition.from,
        toStatus: transition.to,
        transition: transition.id,
        actorType: 'SYSTEM',
        actorUserId: null,
        reason: null,
      });
      return false;
    });
  }
}

function toShipmentOrder(source: OrderShipmentSource) {
  return {
    orderId: source.id,
    orderNumber: source.orderNumber,
    contactName: source.contactName,
    contactPhone: source.contactPhone,
    provinceCode: source.shippingProvinceCode,
    wardCode: source.shippingWardCode,
    address: source.shippingAddress,
    totalWeightGrams: source.totalWeightGrams,
    items: source.items.map((item) => ({ name: item.productName, code: item.sku, quantity: item.quantity, price: item.unitPrice })),
  };
}
