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

/** Biến thể kèm tên Sản phẩm, SKU, giá và trạng thái, kể cả khi Biến thể hoặc Sản phẩm đã ngừng bán (giỏ hàng cần hiển thị). */
export interface VariantSummary {
  id: string;
  sku: string;
  productName: string;
  /** Trạng thái của Biến thể (`ACTIVE`, `ARCHIVED`...); không phản ánh trạng thái Sản phẩm. */
  status: string;
  /** Giá bán (giá gốc). */
  price: bigint;
  /** Giá khuyến mãi đang hiệu lực tại thời điểm hỏi; `null` khi không có. */
  salePrice: bigint | null;
}
