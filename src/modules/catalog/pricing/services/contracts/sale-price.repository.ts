import type { ActiveSalePrice, SalePrice, SaleVariant } from '#src/modules/catalog/pricing/models/sale-price.model.js';

export interface NewSalePrice {
  variantId: string;
  price: bigint;
  startsAt: Date;
  endsAt: Date;
  createdById: string;
}

/**
 * Bảng `sale_prices` (và đọc/khoá `product_variants` để kiểm Giá bán, BR-PRC-01/05). Tự tham gia giao dịch
 * đang mở. Ghi trùng khoảng thời gian của cùng Biến thể ném `ConflictError(OVERLAP_MESSAGE)`.
 */
export abstract class SalePriceRepository {
  /** `SELECT ... FOR UPDATE` các dòng `product_variants` theo `id` tăng dần, cùng thứ tự với checkout; chỉ gọi trong `TransactionRunner.run()`. */
  abstract lockVariants(variantIds: string[]): Promise<void>;
  abstract productExists(productId: string): Promise<boolean>;
  abstract findVariantsOfProduct(productId: string, variantIds: string[]): Promise<SaleVariant[]>;
  abstract findVariantPrice(variantId: string): Promise<bigint>;
  /** SKU của các Biến thể đã có Giá khuyến mãi giao với `[startsAt, endsAt)`. */
  abstract findOverlappingSkus(variantIds: string[], startsAt: Date, endsAt: Date): Promise<string[]>;
  abstract findById(id: string): Promise<SalePrice | null>;
  abstract listForProduct(productId: string): Promise<SalePrice[]>;
  abstract create(input: NewSalePrice): Promise<SalePrice>;
  abstract update(id: string, data: { price?: bigint; startsAt?: Date; endsAt?: Date }): Promise<SalePrice>;
  abstract delete(id: string): Promise<void>;
  abstract findActive(variantIds: string[], at: Date): Promise<Map<string, ActiveSalePrice>>;
  /** Giá khuyến mãi đang/sắp hiệu lực có giá ≥ `price` (chặn hạ Giá bán, BR-PRC-05); `null` khi không có. */
  abstract findBlockingPrice(variantId: string, price: bigint, at: Date): Promise<bigint | null>;
}
