import type { CreateOrderResult, NewOrder } from '#src/modules/checkout/models/checkout.model.js';

/** Bảng `orders` và `order_items`. Tự tham gia giao dịch đang mở. */
export abstract class OrderRepository {
  /**
   * Tạo đơn cùng các dòng đơn, trong giao dịch đang mở. Trùng `order_number` trả `duplicate-order-number` và giao dịch
   * vẫn dùng tiếp được (không ghi gì). Tính thử đã có đơn (unique `quote_id`) ném
   * `ConflictError('Checkout quote has already been used')`.
   */
  abstract create(order: NewOrder): Promise<CreateOrderResult>;
}
