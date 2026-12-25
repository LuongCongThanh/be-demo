import type { ShipmentEventSource } from '#src/modules/fulfillment/models/shipment-event.model.js';

export interface NewShipmentEvent {
  shipmentId: string;
  source: ShipmentEventSource;
  dedupKey: string;
  ghnStatus: string;
  occurredAt: Date;
  rawPayload: Record<string, unknown>;
  /** Đặt ngay khi sự kiện không cần đổi đơn; null = chờ worker `checkout` áp dụng. */
  appliedAt: Date | null;
  nextAttemptAt: Date | null;
}

/** Sự kiện chờ áp dụng vào đơn đã tới lượt thử. */
export interface DueShipmentEventRow {
  id: string;
  orderId: string;
  ghnStatus: string;
  /** Thời điểm GHN báo (`Time` của callback, `updated_date` của Đối soát): `delivered_at` của T11 lấy từ đây. */
  occurredAt: Date;
  attempts: number;
  /** `created_at`: cửa sổ thử lại 24 giờ tính từ đây. */
  receivedAt: Date;
}

/** Mọi đọc/ghi `shipment_events` (inbox sự kiện GHN). Hàm ghi nhập vào giao dịch đang mở nếu có. */
export abstract class ShipmentEventRepository {
  /** `false` khi đã có sự kiện cùng Vận đơn và `dedup_key` (UK chặn lưu lặp, business/05 §4.2). */
  abstract add(event: NewShipmentEvent): Promise<boolean>;
  /** Chưa áp dụng và `next_attempt_at <= now`, theo thứ tự GHN (`occurred_at`) để sự kiện của một đơn áp dụng đúng lượt. */
  abstract findDue(now: Date, limit: number): Promise<DueShipmentEventRow[]>;
  /** Đặt `applied_at` khi còn chưa áp dụng; `false` khi lần chạy khác đã áp dụng. */
  abstract markApplied(id: string, at: Date): Promise<boolean>;
  /** Ghi lượt thử; `nextAttemptAt` null = ngừng thử (sự kiện giữ chưa áp dụng để tra cứu). */
  abstract reschedule(id: string, attempts: number, nextAttemptAt: Date | null): Promise<void>;
}
