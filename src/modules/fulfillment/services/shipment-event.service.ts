import { Injectable, Logger } from '@nestjs/common';
import { Clock } from '#src/infrastructure/clock/clock.port.js';
import { TransactionRunner } from '#src/infrastructure/database/transaction-runner.port.js';
import {
  meaningOfGhnStatus,
  needsOrderChange,
  nextAttemptAt,
  shipmentEventDedupKey,
  type PendingShipmentEvent,
  type ShipmentEventSource,
} from '#src/modules/fulfillment/models/shipment-event.model.js';
import type { Shipment } from '#src/modules/fulfillment/models/shipment.model.js';
import { ShipmentEventRepository } from '#src/modules/fulfillment/services/contracts/shipment-event.repository.js';
import { ShipmentRepository } from '#src/modules/fulfillment/services/contracts/shipment.repository.js';

/** Một trạng thái GHN đã đọc được, từ webhook hoặc từ API tra cứu của Đối soát. */
export interface GhnStatusReport {
  ghnStatus: string;
  occurredAt: Date;
  /** Trường đã lọc của payload GHN (không dữ liệu cá nhân, spec 128 Q20). */
  payload: Record<string, unknown>;
}

export type ShipmentEventReceipt = 'stored' | 'duplicate' | 'unknown_shipment';

/**
 * Lưu sự kiện GHN vào `shipment_events` (fulfillment §5.2): webhook và Đối soát đi chung đường này. Sự kiện chỉ đổi Vận
 * đơn được đặt `applied_at` ngay; sự kiện cần đổi đơn chờ worker `checkout` áp dụng (spec 128 Q3).
 */
@Injectable()
export class ShipmentEventService {
  private readonly logger = new Logger(ShipmentEventService.name);

  constructor(
    private readonly shipments: ShipmentRepository,
    private readonly events: ShipmentEventRepository,
    private readonly transactionRunner: TransactionRunner,
    private readonly clock: Clock,
  ) {}

  /** Webhook: Vận đơn tìm theo `OrderCode`; không khớp thì bỏ (trả 2xx để GHN không chặn hàng đợi của đơn, Q5). */
  async receiveWebhook(ghnOrderCode: string, report: GhnStatusReport): Promise<ShipmentEventReceipt> {
    const shipment = await this.shipments.findByGhnOrderCode(ghnOrderCode);
    if (!shipment) {
      this.logger.warn(`GHN webhook for unknown order code ${ghnOrderCode} ignored`);
      return 'unknown_shipment';
    }
    return this.record(shipment, 'WEBHOOK', report);
  }

  /** Lưu một sự kiện của Vận đơn đã biết; lặp thì không đổi gì. */
  record(shipment: Shipment, source: ShipmentEventSource, { ghnStatus, occurredAt, payload }: GhnStatusReport): Promise<ShipmentEventReceipt> {
    const meaning = meaningOfGhnStatus(ghnStatus);
    if (!meaning) this.logger.warn(`Unknown GHN status ${ghnStatus} for shipment ${shipment.id}`);
    const now = this.clock.now();
    const pending = needsOrderChange(meaning, shipment.status);
    return this.transactionRunner.run(async () => {
      const stored = await this.events.add({
        shipmentId: shipment.id,
        source,
        dedupKey: shipmentEventDedupKey(ghnStatus, occurredAt),
        ghnStatus,
        occurredAt,
        rawPayload: payload,
        appliedAt: pending ? null : now,
        nextAttemptAt: pending ? now : null,
      });
      if (!stored) return 'duplicate';
      await this.shipments.recordGhnEvent(shipment.id, occurredAt, meaning?.shipmentStatus ?? null);
      return 'stored';
    });
  }

  /** Sự kiện chờ áp dụng đã tới lượt, theo thứ tự GHN; worker `checkout` áp dụng từng cái trong giao dịch riêng. */
  async findDue(limit: number): Promise<PendingShipmentEvent[]> {
    const rows = await this.events.findDue(this.clock.now(), limit);
    return rows.flatMap((row) => {
      const outcome = meaningOfGhnStatus(row.ghnStatus)?.outcome;
      return outcome && outcome !== 'progress' ? [{ ...row, outcome }] : [];
    });
  }

  /** Đánh dấu đã áp dụng (trong giao dịch của caller, cùng thay đổi đơn); `false` khi lần chạy khác đã áp dụng. */
  settle(eventId: string): Promise<boolean> {
    return this.events.markApplied(eventId, this.clock.now());
  }

  /** Ghi thêm một lượt thử và hẹn lần sau; `null` = đã ngừng thử (10 lần hoặc 24 giờ, 04-data-flows §9.3). */
  async retryLater(event: PendingShipmentEvent): Promise<Date | null> {
    const attempts = event.attempts + 1;
    const next = nextAttemptAt(attempts, event.receivedAt, this.clock.now());
    await this.events.reschedule(event.id, attempts, next);
    return next;
  }
}
