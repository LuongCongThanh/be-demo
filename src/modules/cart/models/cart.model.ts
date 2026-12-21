/** Trạng thái giỏ; cùng tập giá trị với enum `CartStatus` của Prisma. */
export type CartStatus = 'ACTIVE' | 'CHECKED_OUT';

/** Số lượng tối đa của một Biến thể trong giỏ. */
export const MAX_ITEM_QUANTITY = 10;

/** Giỏ của một Khách hàng (BR-CRT-01); không có hạn lưu (BR-CRT-02 bỏ). */
export interface Cart {
  id: string;
  status: CartStatus;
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
  status: CartStatus;
  items: CartItemView[];
  subtotal: number;
}
