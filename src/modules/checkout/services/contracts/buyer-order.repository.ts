import type { Paginated } from '#src/common/pagination/paginate.js';
import type {
  BuyerOrderDetail,
  BuyerOrderQuery,
  BuyerOrderSummary,
  LockedOrder,
  NewOrderStatusChange,
} from '#src/modules/checkout/models/buyer-order.model.js';

/** Đọc `orders`, `order_items` và đổi trạng thái đơn cho Khách hàng chủ đơn. Mọi hàm lọc theo `userId`: đơn của người khác là không có. */
export abstract class BuyerOrderRepository {
  /** Đơn của `userId`, mới nhất trước (tie-breaker `id`), phân trang trong DB. */
  abstract findPageByUser(userId: string, query: BuyerOrderQuery): Promise<Paginated<BuyerOrderSummary>>;
  /** Đơn có Mã đơn `orderNumber` **và** thuộc `userId`; không khớp cả hai trả `null`. */
  abstract findByNumberForUser(orderNumber: string, userId: string): Promise<BuyerOrderDetail | null>;
  /**
   * Khoá dòng `orders` (`FOR UPDATE`) của đơn có Mã đơn `orderNumber` thuộc `userId`, tới hết giao dịch; `null` như
   * `findByNumberForUser`. Chỉ dùng trong `TransactionRunner.run()`.
   */
  abstract lockByNumberForUser(orderNumber: string, userId: string): Promise<LockedOrder | null>;
  /** `UPDATE orders SET status = to WHERE id AND status = from`; `false` khi trạng thái đã khác `from`. */
  abstract updateStatusIf(orderId: string, from: LockedOrder['status'], to: LockedOrder['status']): Promise<boolean>;
  abstract addStatusChange(change: NewOrderStatusChange): Promise<void>;
}
