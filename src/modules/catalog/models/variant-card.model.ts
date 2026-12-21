/** Size hoặc màu của một Biến thể. */
export interface VariantCardOption {
  id: string;
  code: string;
  name: string;
}

/** Biến thể với Sản phẩm, size, màu: một dòng màn Tồn kho của Back-office (ADR 0035). */
export interface VariantCard {
  variantId: string;
  sku: string;
  productId: string;
  productName: string;
  /** Trạng thái của Biến thể; không phản ánh trạng thái Sản phẩm. */
  status: string;
  size: VariantCardOption;
  color: VariantCardOption;
}

/** `q`: một phần SKU hoặc tên Sản phẩm; `variantIds`: chỉ tìm trong tập này (không gửi thì không giới hạn). */
export interface VariantCardSearch {
  q?: string;
  variantIds?: string[];
  page: number;
  limit: number;
}
