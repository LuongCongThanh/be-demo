import type { VariantWithOptions } from '#src/modules/catalog/product/models/product.model.js';
import type { VariantApplicationResult } from '#src/modules/catalog/product/models/variant-result.model.js';
import type { VariantResponseDto } from '#src/modules/catalog/product/api/dto/variant-response.dto.js';

/**
 * `price` là BigInt trong DB (VND số nguyên) — JSON.stringify không serialize
 * được BigInt, và mọi giá VND đều nằm trong phạm vi an toàn của JS number.
 */
export function toVariantResponse({ ...variant }: VariantWithOptions | VariantApplicationResult): VariantResponseDto {
  const response = { ...variant } as Record<string, unknown>;
  delete response.sizeId;
  delete response.colorId;
  return { ...response, price: Number(variant.price) } as VariantResponseDto;
}
