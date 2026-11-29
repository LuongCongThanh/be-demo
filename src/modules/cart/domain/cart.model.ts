/** Trạng thái giỏ; cùng tập giá trị với enum `CartStatus` của Prisma. */
export type CartStatus = 'ACTIVE' | 'CHECKED_OUT' | 'MERGED';

/** Giỏ Khách vãng lai sống 30 ngày kể từ lần đọc/tạo gần nhất. */
export const CART_TTL_MS = 30 * 24 * 60 * 60_000;
/** Số lượng tối đa của một Biến thể trong giỏ. */
export const MAX_ITEM_QUANTITY = 10;

export interface Cart {
  id: string;
  sessionId: string | null;
  status: CartStatus;
  expiresAt: Date | null;
}

export interface CartItem {
  id: string;
  cartId: string;
  variantId: string;
  quantity: number;
  /** Giá lúc thêm vào giỏ (VND); `null` với dòng cũ chưa có. */
  priceSnapshot: bigint | null;
}

export interface CartItemView {
  id: string;
  variantId: string;
  sku: string;
  productName: string;
  quantity: number;
  regularPrice: number;
  unitPrice: number;
  lineTotal: number;
  priceChanged: boolean;
}

/** Giỏ trả cho Người mua; tiền là `number` như response hiện tại. */
export interface CartView {
  id: string;
  sessionId: string | null;
  status: CartStatus;
  expiresAt: Date | null;
  items: CartItemView[];
  subtotal: number;
}

export interface MergeWarning {
  variantId: string;
  reason: 'Variant unavailable' | 'Quantity capped';
  quantity: number;
}
