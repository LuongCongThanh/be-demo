/** Biến thể đang bán (Biến thể ACTIVE và Sản phẩm ACTIVE) như cart/checkout cần; tiền là `bigint` (VND). */
export interface PurchasableVariant {
  id: string;
  sku: string;
  productName: string;
  sizeName: string;
  colorName: string;
  weightGrams: number;
  /** Giá bán (giá gốc). */
  price: bigint;
  /** Giá khuyến mãi đang hiệu lực tại thời điểm hỏi; `null` khi không có. */
  salePrice: bigint | null;
}
