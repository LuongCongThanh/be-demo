import type { PurchasableVariant } from '#src/modules/catalog/domain/purchasable-variant.model.js';

export abstract class PurchasableVariantRepository {
  /**
   * Biến thể ACTIVE của Sản phẩm ACTIVE trong `variantIds`, kèm Giá khuyến mãi hiệu lực tại `at`.
   * `lockForUpdate` khoá các dòng `product_variants` theo id tăng dần trước khi đọc; chỉ dùng trong
   * `TransactionRunner.run()`.
   */
  abstract findPurchasable(
    variantIds: string[],
    at: Date,
    options: { lockForUpdate: boolean },
  ): Promise<PurchasableVariant[]>;
}
