import type { Shipment } from '#src/modules/fulfillment/models/shipment.model.js';

export interface ShipmentStart {
  orderId: string;
  codAmount: bigint;
  handedOverById: string;
}

/** Mọi đọc/ghi `shipments`. Hàm ghi nhập vào giao dịch đang mở nếu có. */
export abstract class ShipmentRepository {
  abstract findByOrderId(orderId: string): Promise<Shipment | null>;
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
}
