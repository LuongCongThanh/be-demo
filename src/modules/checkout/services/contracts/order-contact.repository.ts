import type { LockedOrderContact, OrderContactPatch } from '#src/modules/checkout/models/order-contact.model.js';

/** Đọc và sửa thông tin giao hàng trên `orders` (BR-ORD-10). */
export abstract class OrderContactRepository {
  /** Khoá dòng `orders` (`FOR UPDATE`) tới hết giao dịch; `null` khi không có. Chỉ dùng trong `TransactionRunner.run()`. */
  abstract lock(orderId: string): Promise<LockedOrderContact | null>;
  abstract update(orderId: string, changes: OrderContactPatch): Promise<void>;
}
