import type { OrderSnapshot } from '#src/modules/checkout/models/order-snapshot.model.js';

/** Đọc `orders`, `order_items` cho Đổi trả và nhập lại hàng; ghi `orders.restocked_at`. */
export abstract class OrderSnapshotRepository {
  /** Khoá dòng `orders` (`FOR UPDATE`) tới hết giao dịch rồi đọc; `null` khi không có. Chỉ dùng trong `TransactionRunner.run()`. */
  abstract lock(orderId: string): Promise<OrderSnapshot | null>;
  abstract find(orderId: string): Promise<OrderSnapshot | null>;
  abstract orderNumbersOf(orderIds: string[]): Promise<Map<string, string>>;
  /** Ghi `restocked_at` khi còn null; `false` khi đơn đã nhập lại. */
  abstract markRestocked(orderId: string, restockedAt: Date): Promise<boolean>;
}
