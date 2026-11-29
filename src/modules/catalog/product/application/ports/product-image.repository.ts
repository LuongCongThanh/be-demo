import type { ProductImage } from '#src/modules/catalog/product/domain/product.model.js';

export interface NewProductImage {
  productId: string;
  colorId: string;
  storageKey: string;
  altText?: string;
  sortOrder?: number;
  isPrimary?: boolean;
}

export type ProductImageChanges = Partial<Pick<ProductImage, 'altText' | 'sortOrder' | 'isPrimary'>>;

/**
 * Bảng `product_images`. Hai request cùng đặt primary cho một màu chạm partial unique index:
 * `create`/`update` ném `ConflictError` ("Another primary image ... retry").
 */
export abstract class ProductImageRepository {
  abstract productExists(productId: string): Promise<boolean>;
  abstract findOne(productId: string, imageId: string): Promise<ProductImage | null>;
  abstract demotePrimary(productId: string, colorId: string): Promise<void>;
  abstract create(input: NewProductImage): Promise<ProductImage>;
  abstract update(imageId: string, changes: ProductImageChanges): Promise<ProductImage>;
  /** Số dòng đã xoá (0 khi ảnh không thuộc Sản phẩm). */
  abstract delete(productId: string, imageId: string): Promise<number>;
}
