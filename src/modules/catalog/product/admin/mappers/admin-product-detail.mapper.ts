import type { ImageStorage } from '#src/infrastructure/storage/storage.port.js';
import { toImageResponse } from '#src/modules/catalog/product/api/mappers/product-image.mapper.js';
import { toProductResponse } from '#src/modules/catalog/product/api/mappers/product-offering.mapper.js';
import { toVariantResponse } from '#src/modules/catalog/product/api/mappers/variant-response.mapper.js';
import type { ProductDetailResponseDto } from '#src/modules/catalog/product/admin/dto/product-detail-response.dto.js';
import type { AdminProductDetail } from '#src/modules/catalog/product/models/product-detail.js';

/** Chi tiết Back-office: mọi Biến thể và ảnh, Vải đã chọn trong khối May đo, món Bộ vest. */
export function toAdminProductDetailResponse(
  { variants, images, fabricIds, suitComponents, stats, ...product }: AdminProductDetail,
  storage: ImageStorage,
): ProductDetailResponseDto {
  const response = toProductResponse(product, stats);
  return {
    ...response,
    bespoke: { ...response.bespoke, fabricIds },
    variants: variants.map(toVariantResponse),
    images: images.map((image) => toImageResponse(image, storage)),
    suitComponents,
  };
}
