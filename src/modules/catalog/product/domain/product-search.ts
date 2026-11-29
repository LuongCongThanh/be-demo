import type { Gender } from '#src/modules/catalog/product/domain/product.model.js';

export const PRODUCT_SORTS = ['newest', 'price_asc', 'price_desc', 'discount_desc'] as const;
export type ProductSort = (typeof PRODUCT_SORTS)[number];

/** Bộ lọc danh sách storefront (BR-CAT-13/14, BR-PRC-03). */
export interface ProductSearch {
  categoryId?: string;
  gender?: Gender[];
  q?: string;
  size?: string[];
  color?: string[];
  minPrice?: number;
  maxPrice?: number;
  onSale?: boolean;
  sort?: ProductSort;
}

/** Một dòng kết quả tìm kiếm: giá theo Giá áp dụng của các Biến thể ACTIVE. */
export interface PricedProduct {
  id: string;
  minPrice: number;
  maxPrice: number;
  minRegularPrice: number;
  maxDiscountPercent: number;
}
