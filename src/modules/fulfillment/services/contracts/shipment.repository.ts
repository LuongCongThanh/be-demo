import type { PolledShipment } from '#src/modules/fulfillment/models/shipment-polling.model.js';
import type { Shipment, ShipmentStatus } from '#src/modules/fulfillment/models/shipment.model.js';

export interface ShipmentStart {
  orderId: string;
  codAmount: bigint;
  handedOverById: string;
}

/** Mọi đọc/ghi `shipments`. Hàm ghi nhập vào giao dịch đang mở nếu có. */
export abstract class ShipmentRepository {
  abstract findByOrderId(orderId: string): Promise<Shipment | null>;
  abstract findByGhnOrderCode(ghnOrderCode: string): Promise<Shipment | null>;
  /**
   * Sự kiện GHN tại `occurredAt`: cập nhật `last_event_at` và trạng thái (khi biết) chỉ nếu mới hơn sự kiện cuối, nên
   * sự kiện tới trễ không kéo Vận đơn lùi (fulfillment §5.2).
   */
  abstract recordGhnEvent(shipmentId: string, occurredAt: Date, status: ShipmentStatus | null): Promise<void>;
  /**
   * Bàn giao: tạo dòng `CREATING`, hoặc đưa dòng `CREATION_FAILED` về `CREATING` (dùng lại dòng, BR-SHP-05). Một câu
   * lệnh nên hai bàn giao đồng thời chỉ một bên thắng. `false`: đơn đã có Vận đơn ở trạng thái khác.
   */
  abstract startCreation(start: ShipmentStart): Promise<boolean>;
  /** Từ `CREATING`/`CREATION_UNKNOWN` sang `CREATED`; `false` khi Vận đơn không còn chờ tạo. */
  abstract markCreated(orderId: string, created: { ghnOrderCode: string; carrierFee: bigint | null }): Promise<boolean>;
  /** Từ `CREATING`/`CREATION_UNKNOWN` sang `CREATION_FAILED` hoặc `CREATION_UNKNOWN`, ghi `last_error`. */
  abstract markPendingAs(orderId: string, status: 'CREATION_FAILED' | 'CREATION_UNKNOWN', error: string): Promise<boolean>;
  /** Kết quả huỷ ở GHN: `CANCELLED`, hoặc chỉ ghi `last_error` khi GHN không cho huỷ. */
  abstract recordCancellation(orderId: string, cancelled: boolean, error: string | null): Promise<void>;
  /**
   * Vận đơn Đối soát cần tra (`POLLED_STATUSES`), chưa ngừng (`poll_attempts` < tối đa) và tới lượt (`next_poll_at` null
   * hoặc đã qua), lâu chưa đổi nhất trước.
   */
  abstract findDueForPolling(now: Date, limit: number): Promise<PolledShipment[]>;
  /** Ghi lịch tra: lỗi tạm thời liên tiếp và lần tra sau; `(0, null)` khi GHN trả lời được. */
  abstract recordPoll(shipmentId: string, pollAttempts: number, nextPollAt: Date | null): Promise<void>;
}
