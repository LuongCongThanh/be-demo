import type { NewOrderFlag, OrderFlagType } from '#src/modules/checkout/models/order-flag.model.js';

/** Ghi `order_flags`. Hàm ghi nhập vào giao dịch đang mở nếu có; gỡ Cờ thuộc Ticket 33. */
export abstract class OrderFlagRepository {
  abstract add(flag: NewOrderFlag): Promise<void>;
  /** Đơn đang có Cờ `type` chưa gỡ. */
  abstract hasOpen(orderId: string, type: OrderFlagType): Promise<boolean>;
}
