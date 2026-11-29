import type { NewOrder, PlacedOrder } from '#src/modules/checkout/domain/checkout.model.js';

/** Bảng `orders` và `order_items`. Tự tham gia giao dịch đang mở. */
export abstract class OrderRepository {
  /**
   * Tạo đơn cùng các dòng đơn. Tính thử đã có đơn (unique `quote_id`) ném
   * `ConflictError('Checkout quote has already been used')`.
   */
  abstract create(order: NewOrder): Promise<PlacedOrder>;
}
