import type { ProductResponseDto } from '#src/modules/catalog/product/api/dto/product-response.dto.js';
import type { BespokeResponseDto, ProductOfferingsResponseDto } from '#src/modules/catalog/product/api/dto/product-offering-response.dto.js';
import type { OfferingColumns } from '#src/modules/catalog/product/models/product-offering-input.rules.js';
import type { Product } from '#src/modules/catalog/product/models/product.model.js';

/** Giá và tồn của các Biến thể ACTIVE; chưa nạp thì bỏ trống để khối Hàng có sẵn trả `null`. */
export interface ReadyToWearStats {
  /** Giá của từng Biến thể ACTIVE (Giá áp dụng ở storefront, Giá bán ở Admin), VND số nguyên. */
  prices: number[];
  /** Có ít nhất một Biến thể ACTIVE còn tồn khả dụng > 0. */
  inStock: boolean;
}

/**
 * Hai khối Phương thức bán của một Sản phẩm (ADR 0019). Hàng có sẵn tắt hoặc chưa nạp `stats`: giá và `inStock` là `null`,
 * nên Sản phẩm chỉ May đo không bao giờ có nhãn "Hết hàng" (BR-CAT-08).
 */
export function toProductOfferings(
  { readyToWearEnabled, bespokeEnabled, bespokePriceFrom }: OfferingColumns,
  stats?: ReadyToWearStats,
): ProductOfferingsResponseDto {
  const priced = readyToWearEnabled && stats && stats.prices.length > 0;
  return {
    readyToWear: {
      enabled: readyToWearEnabled,
      minPrice: priced ? Math.min(...stats.prices) : null,
      maxPrice: priced ? Math.max(...stats.prices) : null,
      inStock: readyToWearEnabled && stats ? stats.inStock : null,
    },
    bespoke: toBespoke({ bespokeEnabled, bespokePriceFrom }),
  };
}

export function toBespoke({ bespokeEnabled, bespokePriceFrom }: Pick<OfferingColumns, 'bespokeEnabled' | 'bespokePriceFrom'>): BespokeResponseDto {
  return { enabled: bespokeEnabled, priceFrom: bespokePriceFrom === null ? null : Number(bespokePriceFrom) };
}

/** Bản ghi Sản phẩm → response: bỏ ba cột lưu trữ, thêm `readyToWear` và `bespoke`. */
export function toProductResponse(product: Product, stats?: ReadyToWearStats): ProductResponseDto {
  const { readyToWearEnabled, bespokeEnabled, bespokePriceFrom, ...rest } = product;
  return { ...rest, ...toProductOfferings({ readyToWearEnabled, bespokeEnabled, bespokePriceFrom }, stats) };
}
