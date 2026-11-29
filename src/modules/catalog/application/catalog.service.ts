import { Injectable } from '@nestjs/common';
import { PurchasableVariantRepository } from '#src/modules/catalog/application/ports/purchasable-variant.repository.js';
import type { PurchasableVariant, VariantSummary } from '#src/modules/catalog/domain/purchasable-variant.model.js';

export type { PurchasableVariant, VariantSummary } from '#src/modules/catalog/domain/purchasable-variant.model.js';

/** Class công khai duy nhất của `CatalogModule`: chỉ chứa hàm module khác (cart, checkout) cần. */
@Injectable()
export class CatalogService {
  constructor(private readonly variants: PurchasableVariantRepository) {}

  /**
   * Biến thể đang bán trong `variantIds` (Biến thể ACTIVE và Sản phẩm ACTIVE, cùng điều kiện với checkout):
   * tên Sản phẩm, SKU, size, màu, cân nặng, giá gốc và Giá khuyến mãi đang chạy tại `at` (mặc định bây giờ).
   * Id không bán được không có trong kết quả; thứ tự kết quả không theo `variantIds`.
   * `lockForUpdate` khoá dòng `product_variants` theo id tăng dần; chỉ dùng trong `TransactionRunner.run()`,
   * ngoài giao dịch sẽ ném lỗi (lỗi lập trình).
   */
  getPurchasableVariants(
    variantIds: string[],
    options?: { lockForUpdate?: boolean; at?: Date },
  ): Promise<PurchasableVariant[]> {
    if (variantIds.length === 0) return Promise.resolve([]);
    return this.variants.findPurchasable(variantIds, options?.at ?? new Date(), {
      lockForUpdate: options?.lockForUpdate ?? false,
    });
  }

  /**
   * Tên Sản phẩm, SKU, trạng thái Biến thể, giá bán và Giá khuyến mãi đang chạy tại `at` (mặc định bây giờ) của
   * `variantIds`, kể cả Biến thể hoặc Sản phẩm đã ngừng bán (giỏ hàng vẫn hiển thị dòng cũ). Id không tồn tại
   * không có trong kết quả; thứ tự kết quả không theo `variantIds`. Không khoá dòng.
   */
  getVariantSummaries(variantIds: string[], options?: { at?: Date }): Promise<VariantSummary[]> {
    if (variantIds.length === 0) return Promise.resolve([]);
    return this.variants.findSummaries(variantIds, options?.at ?? new Date());
  }
}
