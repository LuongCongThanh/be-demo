import type { Paginated } from '#src/common/pagination/paginate.js';
import type { VariantCard, VariantSearch } from '#src/modules/inventory/models/inventory-overview.model.js';

/**
 * Biến thể của `catalog` cho màn Tồn kho (ADR 0035). Adapter là `CatalogService`, ghép ở
 * `src/composition/inventory-directories.module.ts`; `inventory` không import `catalog`.
 */
export abstract class VariantDirectory {
  /** Tìm, sắp theo `sku` rồi `id`, phân trang trong DB; `variantIds` rỗng trả trang rỗng. */
  abstract search(query: VariantSearch): Promise<Paginated<VariantCard>>;
  /** Mô tả các Biến thể có trong `variantIds`, mọi trạng thái; thứ tự không theo `variantIds`. */
  abstract describe(variantIds: string[]): Promise<VariantCard[]>;
}
