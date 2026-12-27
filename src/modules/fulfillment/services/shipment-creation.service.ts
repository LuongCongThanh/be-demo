import { Injectable } from '@nestjs/common';
import { UnavailableError } from '#src/common/errors/business-errors.js';
import { TransactionRunner } from '#src/infrastructure/database/transaction-runner.port.js';
import { Outbox } from '#src/infrastructure/outbox/outbox.port.js';
import type { GhnWardTarget } from '#src/modules/fulfillment/models/ghn-ward-mapping.model.js';
import {
  ShipmentStatus,
  ghnServiceTypeFor,
  isCreationPending,
  shortError,
  type Shipment,
  type ShipmentCreation,
  type ShipmentOrder,
} from '#src/modules/fulfillment/models/shipment.model.js';
import { AdministrativeUnitRepository } from '#src/modules/fulfillment/services/contracts/administrative-unit.repository.js';
import { GhnClient, type GhnOrderRequest } from '#src/modules/fulfillment/services/contracts/ghn-client.port.js';
import { GhnWardMappingRepository } from '#src/modules/fulfillment/services/contracts/ghn-ward-mapping.repository.js';
import { ShipmentRepository } from '#src/modules/fulfillment/services/contracts/shipment.repository.js';

export const SHIPMENT_CREATED_EVENT = 'fulfillment.shipment-created';

/**
 * Tạo Vận đơn GHN cho một đơn đã bàn giao (fulfillment.md §5.1). Gọi GHN ngoài giao dịch; idempotent: Vận đơn đã tạo thì
 * trả lại kết quả, không gọi GHN lần hai; GHN cũng trả lại Vận đơn cũ cho `client_order_code` đã dùng (BR-SHP-05).
 */
@Injectable()
export class ShipmentCreationService {
  constructor(
    private readonly shipments: ShipmentRepository,
    private readonly units: AdministrativeUnitRepository,
    private readonly wardMappings: GhnWardMappingRepository,
    private readonly ghn: GhnClient,
    private readonly outbox: Outbox,
    private readonly transactionRunner: TransactionRunner,
  ) {}

  async create(order: ShipmentOrder): Promise<ShipmentCreation> {
    const shipment = await this.shipments.findByOrderId(order.orderId);
    if (!shipment) throw new Error(`No shipment was handed over for order ${order.orderId}`);
    if (shipment.ghnOrderCode && shipment.status !== ShipmentStatus.CANCELLED) {
      return { outcome: 'created', ghnOrderCode: shipment.ghnOrderCode };
    }
    if (!isCreationPending(shipment.status)) return { outcome: 'skipped' };

    const [mapping] = await this.wardMappings.findByWardCodes([order.wardCode]);
    const request = await this.toRequest(order, shipment, mapping);
    if (typeof request === 'string') return { outcome: 'failed', error: request };
    let result;
    try {
      result = await this.ghn.createOrder(request);
    } catch (error) {
      // Chưa biết GHN đã tạo chưa: để Đối soát (Ticket 128) hoặc lần thử lại của outbox chốt (business/05 §4.5).
      if (error instanceof UnavailableError) await this.shipments.markPendingAs(order.orderId, 'CREATION_UNKNOWN', shortError(error.message));
      throw error;
    }
    if (!result.ok) {
      const wardUnmapped = !mapping && result.mayBeAddress;
      return { outcome: 'failed', error: shortError(result.rejected), ...(wardUnmapped ? { wardUnmapped } : {}) };
    }

    const carrierFee = result.totalFee === null ? null : BigInt(result.totalFee);
    await this.confirmCreated(order.orderId, result.orderCode, carrierFee);
    return { outcome: 'created', ghnOrderCode: result.orderCode };
  }

  /**
   * Vận đơn chờ tạo sang `created` cùng outbox `fulfillment.shipment-created`, một giao dịch. Dùng cả khi Đối soát thấy
   * GHN đã tạo Vận đơn `creation_unknown` (Ticket 128). `false` khi Vận đơn không còn chờ tạo.
   */
  confirmCreated(orderId: string, ghnOrderCode: string, carrierFee: bigint | null): Promise<boolean> {
    return this.transactionRunner.run(async () => {
      if (!(await this.shipments.markCreated(orderId, { ghnOrderCode, carrierFee }))) return false;
      await this.outbox.publish({ type: SHIPMENT_CREATED_EVENT, aggregateType: 'order', aggregateId: orderId, payload: { orderId } });
      return true;
    });
  }

  /** Request gửi GHN, hoặc lý do không gửi được (chuỗi). Đã ánh xạ thì gửi tên nguyên văn của GHN, chưa thì tên danh mục 2 cấp. */
  private async toRequest(order: ShipmentOrder, shipment: Shipment, mapping: GhnWardTarget | undefined): Promise<GhnOrderRequest | string> {
    const [ward, province] = await Promise.all([this.units.findWard(order.wardCode), this.units.findProvince(order.provinceCode)]);
    if (!ward) return `Ward ${order.wardCode} is not in the administrative catalogue`;
    if (!province) return `Province ${order.provinceCode} is not in the administrative catalogue`;
    return {
      clientOrderCode: order.orderNumber,
      toName: order.contactName,
      toPhone: order.contactPhone,
      toAddress: order.address,
      toWardName: mapping?.ghnWardName ?? ward.name,
      toProvinceName: mapping?.ghnProvinceName ?? province.name,
      weightGrams: order.totalWeightGrams,
      serviceTypeId: ghnServiceTypeFor(order.totalWeightGrams),
      codAmount: Number(shipment.codAmount),
      items: order.items,
    };
  }
}
