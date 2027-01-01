import type { Paginated } from '#src/common/pagination/paginate.js';
import type { AdminOrderQuery, AdminOrderRecord, AdminOrderSummary, OrderShipmentSource } from '#src/modules/checkout/models/admin-order.model.js';
import type { LockedOrder, NewOrderStatusChange, OrderStatusEffects } from '#src/modules/checkout/models/buyer-order.model.js';

/** Đọc và đổi trạng thái `orders` cho Quản lý shop trên back-office: mọi đơn, không lọc theo chủ đơn. */
export abstract class AdminOrderRepository {
  /** Đơn khớp bộ lọc, mới nhất trước (tie-breaker `id`), phân trang trong DB. */
  abstract findPage(query: AdminOrderQuery): Promise<Paginated<AdminOrderSummary>>;
  abstract findById(orderId: string): Promise<AdminOrderRecord | null>;
  /** Dữ liệu gửi GHN của đơn; dòng hàng theo thứ tự đặt. */
  abstract findShipmentSource(orderId: string): Promise<OrderShipmentSource | null>;
  /** Số đơn **khác** `orderId` ở `RETURNED_TO_SENDER` có `contact_phone` = `contactPhone` (BR-ORD-11). */
  abstract countOtherReturnedToSender(contactPhone: string, orderId: string): Promise<number>;
  /** Đơn `DELIVERED` có `delivered_at` không sau `deliveredBy`, giao sớm nhất trước, bỏ các đơn `except` (T13). */
  abstract findDeliveredBy(deliveredBy: Date, limit: number, except: string[]): Promise<string[]>;
  /** Khoá dòng `orders` (`FOR UPDATE`) tới hết giao dịch; `null` khi không có. Chỉ dùng trong `TransactionRunner.run()`. */
  abstract lockById(orderId: string): Promise<LockedOrder | null>;
  /**
   * `UPDATE orders SET status = to WHERE id AND status = from`; `false` khi trạng thái đã khác `from`. `changes` ghi cùng
   * câu lệnh (T11, T13, T14).
   */
  abstract updateStatusIf(orderId: string, from: LockedOrder['status'], to: LockedOrder['status'], changes?: OrderStatusEffects): Promise<boolean>;
  abstract addStatusChange(change: NewOrderStatusChange): Promise<void>;
}
