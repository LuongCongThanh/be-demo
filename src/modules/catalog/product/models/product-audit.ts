import type { Product, ProductImage, ProductVariant } from '#src/modules/catalog/product/models/product.model.js';

/** `audit_logs.entity_type` của Sản phẩm, Biến thể và ảnh Sản phẩm (ticket 89). */
export const PRODUCT_AUDIT_ENTITY = 'product';
export const VARIANT_AUDIT_ENTITY = 'variant';
export const PRODUCT_IMAGE_AUDIT_ENTITY = 'product-image';

/** Trường ghi vào `before`/`after`: dữ liệu Admin sửa được và trạng thái, không gồm `createdAt`/`updatedAt`. */
export const PRODUCT_AUDIT_FIELDS = [
  'categoryId',
  'name',
  'slug',
  'description',
  'weightGrams',
  'gender',
  'garmentType',
  'fit',
  'status',
  'readyToWearEnabled',
  'bespokeEnabled',
  'bespokePriceFrom',
  'publishedAt',
] as const satisfies readonly (keyof Product)[];

export const VARIANT_AUDIT_FIELDS = ['productId', 'sku', 'sizeId', 'colorId', 'price', 'status'] as const satisfies readonly (keyof ProductVariant)[];

export const PRODUCT_IMAGE_AUDIT_FIELDS = [
  'productId',
  'colorId',
  'storageKey',
  'altText',
  'sortOrder',
  'isPrimary',
] as const satisfies readonly (keyof ProductImage)[];
