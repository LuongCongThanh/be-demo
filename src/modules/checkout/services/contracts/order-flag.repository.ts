import type { NewOrderFlag, OrderFlagType } from '#src/modules/checkout/models/order-flag.model.js';

/** Ghi `order_flags`. Hàm ghi nhập vào giao dịch đang mở nếu có; gỡ Cờ thuộc Ticket 33. */
export abstract class OrderFlagRepository {
  abstract add(flag: NewOrderFlag): Promise<void>;
  /** Đơn đang có Cờ `type` chưa gỡ. */
  abstract hasOpen(orderId: string, type: OrderFlagType): Promise<boolean>;
  /** Số đơn có Cờ `SHIPMENT_CREATION_FAILED` chưa gỡ với `details.reason`, theo mã phường giao hàng; mỗi đơn đếm một lần. */
  abstract countOpenByWard(reason: string): Promise<Map<string, number>>;
}
