import type { Gender } from '#src/modules/catalog/product/models/product.model.js';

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

/**
 * Một dòng kết quả tìm kiếm. `minPrice`, `maxPrice`, `minRegularPrice`, `maxDiscountPercent` là giá danh sách: giá Hàng
 * có sẵn khi đang bán, không có thì Giá từ (giảm 0) cho Sản phẩm chỉ May đo (BR-CAT-27, ticket 122 Q1).
 */
export interface PricedProduct {
  id: string;
  minPrice: number;
  maxPrice: number;
  minRegularPrice: number;
  maxDiscountPercent: number;
  /** Khoảng Giá áp dụng của Hàng có sẵn; `null` khi không bán Hàng có sẵn. */
  readyToWearMinPrice: number | null;
  readyToWearMaxPrice: number | null;
  /** Nhóm id Biến thể: Sản phẩm thường một nhóm, Bộ vest một nhóm mỗi món đang bán; `[]` khi không bán Hàng có sẵn. */
  stockGroups: string[][];
}

/**
 * Còn hàng của Hàng có sẵn trong danh sách, như chi tiết: mỗi nhóm (Sản phẩm thường, hoặc từng món đang bán của Bộ vest)
 * có ít nhất một Biến thể còn tồn khả dụng; không có nhóm nào thì không còn hàng (BR-CAT-08, ticket 83 Q3).
 */
export function isInStock(stockGroups: string[][], available: ReadonlySet<string>): boolean {
  return stockGroups.length > 0 && stockGroups.every((group) => group.some((variantId) => available.has(variantId)));
}
