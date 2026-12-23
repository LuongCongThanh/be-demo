import { Injectable } from '@nestjs/common';
import { Clock } from '#src/infrastructure/clock/clock.port.js';
import { NotFoundError } from '#src/common/errors/business-errors.js';
import type { Paginated } from '#src/common/pagination/paginate.js';
import { PurchasableVariantRepository } from '#src/modules/catalog/services/contracts/purchasable-variant.repository.js';
import { VariantCardRepository } from '#src/modules/catalog/services/contracts/variant-card.repository.js';
import type { PurchasableVariant, VariantSummary } from '#src/modules/catalog/models/purchasable-variant.model.js';
import type { VariantCard, VariantCardSearch } from '#src/modules/catalog/models/variant-card.model.js';

export type { PurchasableVariant, VariantSummary } from '#src/modules/catalog/models/purchasable-variant.model.js';
export type { VariantCard, VariantCardSearch } from '#src/modules/catalog/models/variant-card.model.js';

/**
 * Class công khai duy nhất của `CatalogModule`: chỉ chứa hàm module khác cần (cart, checkout; màn Tồn kho của
 * `inventory` qua Port `VariantDirectory`, ADR 0035).
 */
@Injectable()
export class CatalogService {
  constructor(
    private readonly variants: PurchasableVariantRepository,
    private readonly variantCards: VariantCardRepository,
    private readonly clock: Clock,
  ) {}

  /**
   * Biến thể đang bán trong `variantIds` (Biến thể ACTIVE và Sản phẩm ACTIVE, cùng điều kiện với checkout):
   * tên Sản phẩm, SKU, size, màu, cân nặng, giá gốc và Giá khuyến mãi đang chạy tại `at` (mặc định bây giờ).
   * Id không bán được không có trong kết quả; thứ tự kết quả không theo `variantIds`.
   * `lockForUpdate` khoá dòng `product_variants` theo id tăng dần; chỉ dùng trong `TransactionRunner.run()`,
   * ngoài giao dịch sẽ ném lỗi (lỗi lập trình).
   */
  getPurchasableVariants(variantIds: string[], options?: { lockForUpdate?: boolean; at?: Date }): Promise<PurchasableVariant[]> {
    if (variantIds.length === 0) return Promise.resolve([]);
    return this.variants.findPurchasable(variantIds, options?.at ?? this.clock.now(), {
      lockForUpdate: options?.lockForUpdate ?? false,
    });
  }

  /**
   * Ném `NotFoundError` khi Biến thể không mua được: cùng điều kiện với checkout (`getPurchasableVariants`), nên giỏ
   * không nhận Biến thể của Sản phẩm `DRAFT`/`ARCHIVED`, đã tắt Hàng có sẵn hoặc chưa có cân nặng (BR-CAT-01, BR-CAT-07).
   */
  async assertVariantSellable(variantId: string): Promise<void> {
    const [variant] = await this.getPurchasableVariants([variantId]);
    if (!variant) throw new NotFoundError('Active variant not found');
  }

  /**
   * Tên Sản phẩm, SKU, trạng thái Biến thể, giá bán và Giá khuyến mãi đang chạy tại `at` (mặc định bây giờ) của
   * `variantIds`, kể cả Biến thể hoặc Sản phẩm đã ngừng bán (giỏ hàng vẫn hiển thị dòng cũ). Id không tồn tại
   * không có trong kết quả; thứ tự kết quả không theo `variantIds`. Không khoá dòng.
   */
  getVariantSummaries(variantIds: string[], options?: { at?: Date }): Promise<VariantSummary[]> {
    if (variantIds.length === 0) return Promise.resolve([]);
    return this.variants.findSummaries(variantIds, options?.at ?? this.clock.now());
  }

  /**
   * Biến thể kèm Sản phẩm, size, màu, mọi trạng thái: `q` là chuỗi con của SKU hoặc tên Sản phẩm (không phân biệt hoa
   * thường và dấu), `variantIds` giới hạn tập tìm. Sắp `sku` rồi `id`, phân trang trong DB.
   */
  searchVariantCards(query: VariantCardSearch): Promise<Paginated<VariantCard>> {
    return this.variantCards.search(query);
  }

  /** Biến thể kèm Sản phẩm, size, màu theo id, mọi trạng thái; id không tồn tại không có trong kết quả. */
  getVariantCards(variantIds: string[]): Promise<VariantCard[]> {
    return this.variantCards.findByIds(variantIds);
  }
}
