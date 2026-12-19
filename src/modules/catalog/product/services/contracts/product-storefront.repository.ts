import type { Fabric } from '#src/modules/catalog/fabric/models/fabric.model.js';
import type { PricedProduct, ProductSearch } from '#src/modules/catalog/product/models/product-search.js';
import type { Product, ProductImage, ProductWithDetails, VariantWithOptions } from '#src/modules/catalog/product/models/product.model.js';

export interface CategoryVisibility {
  id: string;
  parentId: string | null;
  isVisible: boolean;
}

/** Đọc công khai: chỉ Sản phẩm ACTIVE và Biến thể ACTIVE. */
export abstract class ProductStorefrontRepository {
  abstract findCategoryVisibility(): Promise<CategoryVisibility[]>;
  abstract searchPage(search: ProductSearch, at: Date, skip: number, take: number): Promise<PricedProduct[]>;
  abstract searchCount(search: ProductSearch, at: Date): Promise<number>;
  /** Sản phẩm theo id kèm đúng một ảnh thẻ (primary trước, rồi theo thứ tự hiển thị). */
  abstract findWithCardImage(ids: string[]): Promise<Array<Product & { images: ProductImage[] }>>;
  abstract findVisibleWithDetails(where: { id: string } | { slug: string }): Promise<ProductWithDetails | null>;
  /** Vải đang hiện trong danh sách Vải của Sản phẩm (BR-CAT-24.3, 25.2). */
  abstract findVisibleFabrics(productId: string): Promise<Fabric[]>;
  abstract isVisible(productId: string): Promise<boolean>;
  abstract findVisibleVariants(productId: string, skip: number, take: number): Promise<VariantWithOptions[]>;
  abstract countVisibleVariants(productId: string): Promise<number>;
  abstract findVisibleVariant(productId: string, variantId: string): Promise<VariantWithOptions | null>;
}
