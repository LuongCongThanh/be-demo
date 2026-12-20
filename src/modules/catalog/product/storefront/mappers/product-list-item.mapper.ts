import { toProductResponse } from '#src/modules/catalog/product/api/mappers/product-offering.mapper.js';
import type { ProductListEntry } from '#src/modules/catalog/product/services/storefront-product-list.service.js';
import type { ProductListItemResponseDto } from '#src/modules/catalog/product/storefront/dto/product-list-item-response.dto.js';

/** Mục danh sách storefront → response: khối `readyToWear`, `bespoke` cùng hình dạng chi tiết (ticket 122). */
export function toProductListItemResponse({ product, prices, readyToWear, imageUrl }: ProductListEntry): ProductListItemResponseDto {
  return { ...toProductResponse(product, readyToWear), ...prices, imageUrl };
}
