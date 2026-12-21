import type { Paginated } from '#src/common/pagination/paginate.js';
import type { VariantCard, VariantCardSearch } from '#src/modules/catalog/models/variant-card.model.js';

/** Đọc Biến thể kèm Sản phẩm, size, màu cho màn Tồn kho (ADR 0035). */
export abstract class VariantCardRepository {
  /** Tìm, sắp `sku` rồi `id`, phân trang trong DB. */
  abstract search(query: VariantCardSearch): Promise<Paginated<VariantCard>>;
  /** Các Biến thể có trong `variantIds`, mọi trạng thái; thứ tự không theo `variantIds`. */
  abstract findByIds(variantIds: string[]): Promise<VariantCard[]>;
}
