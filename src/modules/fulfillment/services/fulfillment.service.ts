import { Injectable } from '@nestjs/common';
import { ConflictError, InvalidInputError } from '#src/common/errors/business-errors.js';
import { Outbox } from '#src/infrastructure/outbox/outbox.port.js';
import { isAdministrativeCode } from '#src/modules/fulfillment/models/administrative-unit.model.js';
import {
  ShipmentStatus,
  hasDeliveryResult,
  isCreatedAtGhn,
  isCreationPending,
  isShipmentInProgress,
  shortError,
  type ShipmentCreation,
  type ShipmentOrder,
} from '#src/modules/fulfillment/models/shipment.model.js';
import { AdministrativeUnitRepository } from '#src/modules/fulfillment/services/contracts/administrative-unit.repository.js';
import { GhnClient } from '#src/modules/fulfillment/services/contracts/ghn-client.port.js';
import { ShipmentRepository } from '#src/modules/fulfillment/services/contracts/shipment.repository.js';
import { GhnWardMappingService, type GhnWardChoice } from '#src/modules/fulfillment/services/ghn-ward-mapping.service.js';
import { ShipmentCreationService } from '#src/modules/fulfillment/services/shipment-creation.service.js';
import { ShipmentEventService } from '#src/modules/fulfillment/services/shipment-event.service.js';
import { ShipmentPollingService, type PollResult, type UnknownCreationResult } from '#src/modules/fulfillment/services/shipment-polling.service.js';
import { ShippingFeeService } from '#src/modules/fulfillment/services/shipping-fee.service.js';
import type { ShippingFee, ShippingFeeRequest } from '#src/modules/fulfillment/models/shipping-fee.model.js';
import type { GhnWardMapping, GhnWardTarget, WardWithMapping } from '#src/modules/fulfillment/models/ghn-ward-mapping.model.js';
import type { PendingShipmentEvent } from '#src/modules/fulfillment/models/shipment-event.model.js';
import type { PolledShipment } from '#src/modules/fulfillment/models/shipment-polling.model.js';

export type { GhnWardChoice, PollResult, ShippingFee, UnknownCreationResult, WardWithMapping };
/** Vận đơn `creation_unknown` Đối soát trả về; caller chỉ đọc `orderId` và chuyển lại nguyên vẹn. */
export type UnknownCreation = PolledShipment;

/** Sự kiện GHN chờ worker `checkout` áp dụng vào đơn (Ticket 128). */
export type DueShipmentEvent = PendingShipmentEvent;

export const HANDOVER_REQUESTED_EVENT = 'fulfillment.handover-requested';

export interface HandoverRequest {
  orderId: string;
  /** Tổng tiền với đơn COD, 0 với đơn đã thanh toán online (BR-SHP-07). */
  codAmount: bigint;
  actorUserId: string;
}

/** Class công khai của module: phần `checkout` và `user-profile` cần. */
@Injectable()
export class FulfillmentService {
  constructor(
    private readonly units: AdministrativeUnitRepository,
    private readonly shipments: ShipmentRepository,
    private readonly creation: ShipmentCreationService,
    private readonly ghn: GhnClient,
    private readonly outbox: Outbox,
    private readonly shipmentEvents: ShipmentEventService,
    private readonly polling: ShipmentPollingService,
    private readonly wardMappings: GhnWardMappingService,
    private readonly shippingFees: ShippingFeeService,
  ) {}

  /**
   * Địa chỉ giao hàng phải là một phường/xã đang hoạt động thuộc đúng tỉnh/thành đang hoạt động (BR-ORD-04). Lỗi có
   * `code` để client báo đúng trường sai (ADR 0025).
   */
  async assertDeliveryArea({ provinceCode, wardCode }: { provinceCode: string; wardCode: string }): Promise<void> {
    const province = isAdministrativeCode(provinceCode) ? await this.units.findProvince(provinceCode) : null;
    if (!province?.isActive) {
      throw new InvalidInputError('Province does not exist or is no longer active', { code: 'invalid_province' });
    }
    const ward = isAdministrativeCode(wardCode) ? await this.units.findWard(wardCode) : null;
    if (!ward?.isActive || ward.provinceCode !== provinceCode) {
      throw new InvalidInputError('Ward does not exist, is no longer active or is not in the province', { code: 'invalid_ward' });
    }
  }

  /** Phí ship GHN, hoặc `fallbackFee` khi không có phí của GHN (BR-SHP-01, 02). Gọi GHN nên caller gọi ngoài giao dịch. */
  quoteShippingFee(request: ShippingFeeRequest): Promise<ShippingFee> {
    return this.shippingFees.quote(request);
  }

  /**
   * Bàn giao (caller mở giao dịch và khoá đơn): Vận đơn sang `CREATING` và outbox `fulfillment.handover-requested`, nên
   * Vận đơn chỉ được tạo nếu giao dịch commit. Chỉ bàn giao lại được khi lần trước thất bại (BR-SHP-05).
   */
  async requestHandover({ orderId, codAmount, actorUserId }: HandoverRequest): Promise<void> {
    if (!(await this.shipments.startCreation({ orderId, codAmount, handedOverById: actorUserId }))) {
      throw new ConflictError('Order already has a shipment in progress', { code: 'shipment_in_progress' });
    }
    await this.outbox.publish({ type: HANDOVER_REQUESTED_EVENT, aggregateType: 'order', aggregateId: orderId, payload: { orderId } });
  }

  /** Vận đơn đang `CREATING`/`CREATION_UNKNOWN`: guard của T9 (business/05 §4.5). */
  async hasPendingCreation(orderId: string): Promise<boolean> {
    const shipment = await this.shipments.findByOrderId(orderId);
    return shipment !== null && isCreationPending(shipment.status);
  }

  /** Đơn có Vận đơn đang tạo hoặc đã tạo và chưa huỷ: guard của sửa thông tin giao hàng (business/05 §4.8). */
  async hasShipmentInProgress(orderId: string): Promise<boolean> {
    const shipment = await this.shipments.findByOrderId(orderId);
    return shipment !== null && isShipmentInProgress(shipment.status);
  }

  /** GHN đã báo đã giao hoặc hoàn về, kể cả khi đơn chưa kịp áp dụng: guard của T14. */
  async hasDeliveryResult(orderId: string): Promise<boolean> {
    const shipment = await this.shipments.findByOrderId(orderId);
    return shipment !== null && hasDeliveryResult(shipment.status);
  }

  /** Gọi GHN tạo Vận đơn (ngoài giao dịch); idempotent, xem `ShipmentCreationService`. */
  createShipment(order: ShipmentOrder): Promise<ShipmentCreation> {
    return this.creation.create(order);
  }

  /** Ghi `creation_failed` (gọi trong giao dịch của caller, cùng Cờ). `false` khi Vận đơn không còn chờ tạo. */
  recordCreationFailure(orderId: string, error: string): Promise<boolean> {
    return this.shipments.markPendingAs(orderId, 'CREATION_FAILED', error);
  }

  /** Yêu cầu GHN huỷ Vận đơn đã tạo (gọi ngoài giao dịch). `false` khi không có Vận đơn ở GHN hoặc GHN không cho huỷ; đã huỷ rồi thì không gọi GHN. */
  async cancelShipment(orderId: string): Promise<boolean> {
    const shipment = await this.shipments.findByOrderId(orderId);
    if (!shipment?.ghnOrderCode || !isCreatedAtGhn(shipment.status)) return false;
    if (shipment.status === ShipmentStatus.CANCELLED) return true;
    const cancelled = await this.ghn.cancelOrder(shipment.ghnOrderCode);
    await this.shipments.recordCancellation(orderId, cancelled, cancelled ? null : shortError('GHN refused to cancel the shipment'));
    return cancelled;
  }

  /** Sự kiện GHN đã tới lượt áp dụng vào đơn, theo thứ tự GHN. */
  findDueShipmentEvents(limit: number): Promise<DueShipmentEvent[]> {
    return this.shipmentEvents.findDue(limit);
  }

  /** Đánh dấu sự kiện đã áp dụng, trong giao dịch của caller; `false` khi lần chạy khác đã áp dụng. */
  settleShipmentEvent(eventId: string): Promise<boolean> {
    return this.shipmentEvents.settle(eventId);
  }

  /** Hẹn áp dụng lại sự kiện tới sớm hoặc lỗi; `null` khi đã ngừng thử. */
  retryShipmentEventLater(event: DueShipmentEvent): Promise<Date | null> {
    return this.shipmentEvents.retryLater(event);
  }

  /** Đối soát (gọi ngoài giao dịch): tra GHN cho Vận đơn tới lượt, trả Vận đơn `creation_unknown` cần tra theo Mã đơn. */
  pollShipments(limit: number, deadline: Date): Promise<PollResult> {
    return this.polling.pollShipments(limit, deadline);
  }

  /** Chốt Vận đơn `creation_unknown` theo Mã đơn (gọi ngoài giao dịch), xem `ShipmentPollingService`. */
  resolveUnknownCreation(shipment: UnknownCreation, orderNumber: string): Promise<UnknownCreationResult> {
    return this.polling.resolveUnknownCreation(shipment, orderNumber);
  }

  /** Phường/xã đang hoạt động kèm ánh xạ GHN, chưa xếp thứ tự (US-1004). */
  listWardMappings(unmappedOnly: boolean): Promise<WardWithMapping[]> {
    return this.wardMappings.list(unmappedOnly);
  }

  getWardMapping(wardCode: string): Promise<WardWithMapping> {
    return this.wardMappings.get(wardCode);
  }

  /** Kiểm ID phường GHN với danh mục GHN và lấy tên (gọi ngoài giao dịch). */
  findGhnWardTarget(wardCode: string, choice: GhnWardChoice): Promise<GhnWardTarget> {
    return this.wardMappings.findTarget(wardCode, choice);
  }

  /** Lưu ánh xạ Admin xác nhận, trong giao dịch của caller; trả ánh xạ bị thay. */
  confirmWardMapping(wardCode: string, target: GhnWardTarget, adminId: string): Promise<GhnWardMapping | null> {
    return this.wardMappings.confirm(wardCode, target, adminId);
  }
}
