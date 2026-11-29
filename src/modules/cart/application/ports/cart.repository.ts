import type { Cart, CartItem } from '#src/modules/cart/domain/cart.model.js';

/** Mọi đọc/ghi `carts` và `cart_items`. */
export abstract class CartRepository {
  abstract findById(cartId: string): Promise<Cart | null>;
  /** Giỏ Khách vãng lai còn hiệu lực: `ACTIVE` và `expiresAt > now`. */
  abstract findActiveGuest(sessionId: string, now: Date): Promise<Cart | null>;
  abstract findActiveCustomer(userId: string): Promise<Cart | null>;
  abstract createGuest(sessionId: string, expiresAt: Date): Promise<Cart>;
  abstract createCustomer(userId: string): Promise<Cart>;
  abstract setExpiresAt(cartId: string, expiresAt: Date): Promise<void>;
  /** Đánh dấu giỏ đã gộp và hết hạn ngay tại `now`. */
  abstract markMerged(cartId: string, now: Date): Promise<void>;
  /**
   * `SELECT ... FOR UPDATE` các dòng `carts`, theo `id` tăng dần để hai giỏ luôn khoá cùng thứ tự (ADR-0009).
   * Chỉ dùng trong `TransactionRunner.run()`; ngoài giao dịch ném lỗi (lỗi lập trình).
   */
  abstract lockCarts(cartIds: string[]): Promise<void>;
  abstract listItems(cartId: string): Promise<CartItem[]>;
  abstract findItem(cartId: string, itemId: string): Promise<CartItem | null>;
  abstract findItemByVariant(cartId: string, variantId: string): Promise<CartItem | null>;
  /** Thêm dòng hoặc đặt lại số lượng; `priceSnapshot` chỉ ghi khi tạo dòng mới. */
  abstract upsertItem(cartId: string, variantId: string, quantity: number, priceSnapshot: bigint): Promise<void>;
  abstract setItemQuantity(itemId: string, quantity: number): Promise<void>;
  /** Trả `false` khi không có dòng nào thuộc giỏ này bị xoá. */
  abstract deleteItem(cartId: string, itemId: string): Promise<boolean>;
}
