import type { VariantWithOptions } from '#src/modules/catalog/product/models/product.model.js';

export type VariantApplicationResult = Omit<VariantWithOptions, 'price' | 'sizeId' | 'colorId'> & { price: number };

export function toVariantApplicationResult(variant: VariantWithOptions): VariantApplicationResult {
  const { sizeId: _sizeId, colorId: _colorId, price, ...rest } = variant;
  return { ...rest, price: Number(price) };
}
