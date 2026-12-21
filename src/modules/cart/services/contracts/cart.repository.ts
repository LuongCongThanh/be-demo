import type { Cart, CartItem } from '#src/modules/cart/models/cart.model.js';

/** Mọi đọc/ghi `carts` và `cart_items`. */
export abstract class CartRepository {
  abstract findById(cartId: string): Promise<Cart | null>;
  abstract findActiveCustomer(userId: string): Promise<Cart | null>;
  abstract createCustomer(userId: string): Promise<Cart>;
  /**
   * `SELECT ... FOR UPDATE` các dòng `carts`, theo `id` tăng dần (ADR-0009).
   * Chỉ dùng trong `TransactionRunner.run()`; ngoài giao dịch ném lỗi (lỗi lập trình).
   */
  abstract lockCarts(cartIds: string[]): Promise<void>;
  /** Đóng giỏ sau khi đặt đơn (`CHECKED_OUT`); gọi sau `lockCarts` trong cùng giao dịch. */
  abstract markCheckedOut(cartId: string): Promise<void>;
  /** Đặt lại số lượng nhiều dòng của một giỏ; `quantity` 0 thì xoá dòng. */
  abstract setItemQuantities(cartId: string, updates: { itemId: string; quantity: number }[]): Promise<void>;
  abstract listItems(cartId: string): Promise<CartItem[]>;
  abstract findItem(cartId: string, itemId: string): Promise<CartItem | null>;
  abstract findItemByVariant(cartId: string, variantId: string): Promise<CartItem | null>;
  /** Thêm dòng hoặc đặt lại số lượng; `priceSnapshot` chỉ ghi khi tạo dòng mới. */
  abstract upsertItem(cartId: string, variantId: string, quantity: number, priceSnapshot: bigint): Promise<void>;
  abstract setItemQuantity(itemId: string, quantity: number): Promise<void>;
  /** Trả `false` khi không có dòng nào thuộc giỏ này bị xoá. */
  abstract deleteItem(cartId: string, itemId: string): Promise<boolean>;
}
