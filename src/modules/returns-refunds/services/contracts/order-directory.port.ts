import type { OrderSnapshot } from '#src/modules/returns-refunds/models/order-snapshot.model.js';

/**
 * Đọc Đơn hàng của `checkout`. Ghép ở `src/composition/order-directory.module.ts`: `checkout` gọi module này (guard T13) nên
 * module này không import `checkout` (module-architecture-conventions §7).
 */
export abstract class OrderDirectory {
  /** Khoá dòng đơn tới hết giao dịch rồi đọc; `null` khi không có. Chỉ dùng trong `TransactionRunner.run()`. */
  abstract lock(orderId: string): Promise<OrderSnapshot | null>;
  abstract find(orderId: string): Promise<OrderSnapshot | null>;
  /** Mã đơn theo id đơn. */
  abstract orderNumbersOf(orderIds: string[]): Promise<Map<string, string>>;
}
