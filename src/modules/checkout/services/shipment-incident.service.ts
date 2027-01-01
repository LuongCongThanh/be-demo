import { Injectable } from '@nestjs/common';
import { ConflictError, InvalidInputError } from '#src/common/errors/business-errors.js';
import { Clock } from '#src/infrastructure/clock/clock.port.js';
import { Outbox } from '#src/infrastructure/outbox/outbox.port.js';
import { FulfillmentService } from '#src/modules/fulfillment/services/fulfillment.service.js';
import { OrderFlagRepository } from '#src/modules/checkout/services/contracts/order-flag.repository.js';
import type { GoodsAtCancel } from '#src/modules/checkout/models/checkout.model.js';
import { ORDER_CANCELLED_EVENT } from '#src/modules/checkout/models/order-event.model.js';
import { OrderFlagType } from '#src/modules/checkout/models/order-flag.model.js';

/**
 * Phần riêng của T14, huỷ đơn đang giao khi Vận đơn gặp sự cố (US-609, business/05 §4.7). Gọi trong giao dịch đã khoá đơn.
 * Không đụng Tồn kho và lượt Voucher (BR-VCH-08): hàng chưa rời Kho chờ Quản lý shop xác nhận nhập lại (`OrderRestockService`).
 */
@Injectable()
export class ShipmentIncidentService {
  constructor(
    private readonly flags: OrderFlagRepository,
    private readonly fulfillment: FulfillmentService,
    private readonly outbox: Outbox,
    private readonly clock: Clock,
  ) {}

  /**
   * Đơn có Cờ sự cố chưa gỡ, GHN chưa báo đã giao hay hoàn về (sự kiện có thể đang chờ worker áp dụng), và Staff đã xác
   * nhận hàng ở đâu; trả lựa chọn đó.
   */
  async assertCancellable(orderId: string, goods: GoodsAtCancel | undefined): Promise<GoodsAtCancel> {
    if (!(await this.flags.hasOpen(orderId, OrderFlagType.SHIPMENT_EXCEPTION))) {
      throw new ConflictError('A shipping order can be cancelled only while it has an open shipment exception', { code: 'invalid_transition' });
    }
    if (await this.fulfillment.hasDeliveryResult(orderId)) {
      throw new ConflictError('GHN has already reported the result of this delivery', { code: 'invalid_transition' });
    }
    if (!goods) throw new InvalidInputError('goods is required to cancel a shipping order');
    return goods;
  }

  /** Cờ sự cố đã xử lý xong bằng việc huỷ; worker yêu cầu GHN huỷ Vận đơn sau khi giao dịch commit. */
  async settle(orderId: string, actorUserId: string): Promise<void> {
    await this.flags.resolveOpen(orderId, OrderFlagType.SHIPMENT_EXCEPTION, { resolvedById: actorUserId, resolvedAt: this.clock.now() });
    await this.outbox.publish({ type: ORDER_CANCELLED_EVENT, aggregateType: 'order', aggregateId: orderId, payload: { orderId } });
  }
}
