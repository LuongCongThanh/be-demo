import type { ImageStorage } from '#src/infrastructure/storage/storage.port.js';
import { toFabricResponse } from '#src/modules/catalog/fabric/api/mappers/fabric.mapper.js';
import { toStyleOptionResponse } from '#src/modules/catalog/style-option/api/mappers/style-option.mapper.js';
import type { BespokeOptionsResponseDto } from '#src/modules/catalog/product/api/dto/bespoke-options-response.dto.js';
import { toImageResponse } from '#src/modules/catalog/product/api/mappers/product-image.mapper.js';
import { toProductResponse } from '#src/modules/catalog/product/api/mappers/product-offering.mapper.js';
import { toVariantResponse } from '#src/modules/catalog/product/api/mappers/variant-response.mapper.js';
import type {
  BespokeOptions,
  PricedVariant,
  StorefrontProductDetail,
  SuitComponentDetail,
} from '#src/modules/catalog/product/models/product-detail.js';
import type {
  StorefrontProductDetailResponseDto,
  StorefrontVariantResponseDto,
  SuitComponentDetailResponseDto,
} from '#src/modules/catalog/product/storefront/dto/storefront-product-detail-response.dto.js';

/** Biến thể kèm Giá áp dụng; bỏ `sizeId`, `colorId` như `toVariantResponse`. */
export function toStorefrontVariantResponse({ effectivePrice, salePrice, ...variant }: PricedVariant): StorefrontVariantResponseDto {
  return { ...toVariantResponse(variant), effectivePrice, salePrice };
}

function toSuitComponentResponse({ garmentType, product, stats, variants }: SuitComponentDetail): SuitComponentDetailResponseDto {
  const { id, name, slug, readyToWear } = toProductResponse(product, stats);
  return {
    garmentType,
    id,
    name,
    slug,
    readyToWear,
    variants: variants.map(({ inStock, ...variant }) => ({ ...toStorefrontVariantResponse(variant), inStock })),
  };
}

function toBespokeOptionsResponse({ fits, styleKind, fabrics, styles }: BespokeOptions, storage: ImageStorage): BespokeOptionsResponseDto {
  const styleResponses = styles?.map((style) => toStyleOptionResponse(style, storage)) ?? null;
  return {
    fabrics: fabrics.map((fabric) => toFabricResponse(fabric, storage)),
    fits,
    lapelStyles: styleKind === 'LAPEL' ? styleResponses : null,
    collarStyles: styleKind === 'COLLAR' ? styleResponses : null,
  };
}

/** Chi tiết Sản phẩm công khai: hai khối Phương thức bán, Biến thể kèm Giá áp dụng, ảnh, món Bộ vest. */
export function toStorefrontProductDetailResponse(
  { variants, images, stats, bespokeOptions, suitComponents, ...product }: StorefrontProductDetail,
  storage: ImageStorage,
): StorefrontProductDetailResponseDto {
  const response = toProductResponse(product, stats);
  return {
    ...response,
    bespoke: { ...response.bespoke, options: bespokeOptions ? toBespokeOptionsResponse(bespokeOptions, storage) : null },
    variants: variants.map(toStorefrontVariantResponse),
    images: images.map((image) => toImageResponse(image, storage)),
    suitComponents: suitComponents.map(toSuitComponentResponse),
  };
}
