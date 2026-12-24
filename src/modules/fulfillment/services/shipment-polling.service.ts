import { Injectable, Logger } from '@nestjs/common';
import { UnavailableError } from '#src/common/errors/business-errors.js';
import { Clock } from '#src/infrastructure/clock/clock.port.js';
import { isCreationGivenUp, MAX_POLL_ATTEMPTS, nextPollAt, type PolledShipment } from '#src/modules/fulfillment/models/shipment-polling.model.js';
import { ShipmentStatus } from '#src/modules/fulfillment/models/shipment.model.js';
import { GhnAccessDeniedError, GhnClient } from '#src/modules/fulfillment/services/contracts/ghn-client.port.js';
import { ShipmentRepository } from '#src/modules/fulfillment/services/contracts/shipment.repository.js';
import { ShipmentCreationService } from '#src/modules/fulfillment/services/shipment-creation.service.js';
import { ShipmentEventService } from '#src/modules/fulfillment/services/shipment-event.service.js';

export interface PollResult {
  /** GHN từ chối quyền: lượt chạy dừng, cần người xử lý. */
  accessDenied: boolean;
  /** Vận đơn `creation_unknown` tới lượt: caller tra theo Mã đơn qua `resolveUnknownCreation`. */
  unknownCreations: PolledShipment[];
}

export type UnknownCreationResult = 'created' | 'waiting' | 'given_up' | 'retry_later' | 'access_denied';

/**
 * Đối soát (fulfillment §10.1, spec 128 AC03): tra GHN cho Vận đơn webhook có thể đã bỏ sót, lưu trạng thái như một sự
 * kiện `RECONCILIATION` (cùng đường với webhook, khử trùng lặp theo trạng thái + thời điểm GHN). Lỗi tạm thời → backoff
 * theo từng Vận đơn; bị từ chối quyền → dừng lượt chạy. Cảnh báo bằng log lỗi khoá cố định (Q17).
 */
@Injectable()
export class ShipmentPollingService {
  private readonly logger = new Logger(ShipmentPollingService.name);

  constructor(
    private readonly shipments: ShipmentRepository,
    private readonly ghn: GhnClient,
    private readonly events: ShipmentEventService,
    private readonly creation: ShipmentCreationService,
    private readonly clock: Clock,
  ) {}

  /**
   * Không bắt đầu lượt tra mới sau `deadline`: job chạy chung hàng đợi với outbox, nên một lượt dài (GHN chậm, mỗi lượt
   * tra tới timeout) giữ chân job bàn giao. Vận đơn chưa tới lượt vẫn ở hàng chờ cho lần chạy sau.
   */
  async pollShipments(limit: number, deadline: Date): Promise<PollResult> {
    const unknownCreations: PolledShipment[] = [];
    for (const shipment of await this.shipments.findDueForPolling(this.clock.now(), limit)) {
      if (shipment.status === ShipmentStatus.CREATION_UNKNOWN || !shipment.ghnOrderCode) {
        unknownCreations.push(shipment);
        continue;
      }
      if (this.clock.now() >= deadline) break;
      if ((await this.poll(shipment, shipment.ghnOrderCode)) === 'denied') return { accessDenied: true, unknownCreations: [] };
    }
    return { accessDenied: false, unknownCreations };
  }

  /**
   * Vận đơn `creation_unknown`: GHN có đơn theo Mã đơn → `created` (caller chuyển T10); không có và đã 24 giờ không đổi →
   * `given_up` (caller ghi `creation_failed` và Cờ); chưa tới 24 giờ → `waiting` (spec 128 Q2).
   */
  async resolveUnknownCreation(shipment: PolledShipment, orderNumber: string): Promise<UnknownCreationResult> {
    try {
      const lookup = await this.ghn.findOrderByClientCode(orderNumber);
      await this.recordAnswer(shipment);
      if (lookup.found) {
        await this.creation.confirmCreated(shipment.orderId, lookup.orderCode, null);
        return 'created';
      }
      return isCreationGivenUp(shipment.updatedAt, this.clock.now()) ? 'given_up' : 'waiting';
    } catch (error) {
      return (await this.recordFailure(shipment, error)) === 'denied' ? 'access_denied' : 'retry_later';
    }
  }

  private async poll(shipment: PolledShipment, ghnOrderCode: string): Promise<'ok' | 'retry' | 'denied'> {
    try {
      const lookup = await this.ghn.findOrder(ghnOrderCode);
      if (!lookup.found) {
        await this.stopPolling(shipment, `GHN has no order ${ghnOrderCode}`);
        return 'ok';
      }
      await this.recordAnswer(shipment);
      const { status, updatedAt } = lookup;
      await this.events.record(shipment, 'RECONCILIATION', {
        ghnStatus: status,
        occurredAt: updatedAt,
        payload: { OrderCode: ghnOrderCode, Status: status, Time: updatedAt.toISOString() },
      });
      return 'ok';
    } catch (error) {
      return this.recordFailure(shipment, error);
    }
  }

  /** GHN trả lời được: xoá lịch backoff nếu đang có. */
  private async recordAnswer(shipment: PolledShipment): Promise<void> {
    if (shipment.pollAttempts > 0) await this.shipments.recordPoll(shipment.id, 0, null);
  }

  /** Mã GHN đã biết mà GHN báo không có: tra lại không giúp gì, ngừng và cảnh báo (spec 128 Q12); webhook vẫn cập nhật. */
  private async stopPolling(shipment: PolledShipment, reason: string): Promise<void> {
    await this.shipments.recordPoll(shipment.id, MAX_POLL_ATTEMPTS, null);
    this.logger.error(`shipment_reconciliation_gave_up: shipment ${shipment.id}: ${reason}`);
  }

  private async recordFailure(shipment: PolledShipment, error: unknown): Promise<'retry' | 'denied'> {
    if (error instanceof GhnAccessDeniedError) {
      this.logger.error(`shipment_reconciliation_access_denied: GHN refused shipment lookups (${error.message})`);
      return 'denied';
    }
    if (!(error instanceof UnavailableError)) throw error;
    const attempts = shipment.pollAttempts + 1;
    const next = nextPollAt(attempts, this.clock.now());
    await this.shipments.recordPoll(shipment.id, attempts, next);
    if (!next) this.logger.error(`shipment_reconciliation_gave_up: shipment ${shipment.id} after ${attempts} failed GHN lookups`);
    return 'retry';
  }
}
