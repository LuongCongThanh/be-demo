import type { ProductImage } from '#src/modules/catalog/product/models/product.model.js';

export interface NewProductImage {
  productId: string;
  /** Bỏ trống hoặc `null` = ảnh chung. */
  colorId?: string | null;
  storageKey: string;
  altText?: string;
  sortOrder?: number;
  isPrimary?: boolean;
}

export type ProductImageChanges = Partial<Pick<ProductImage, 'altText' | 'sortOrder' | 'isPrimary'>>;

/**
 * Bảng `product_images`. Hai request cùng đặt primary cho một màu (hoặc cùng nhóm ảnh chung) chạm partial unique index:
 * `create`/`update` ném `ConflictError` ("Another primary image ... retry").
 */
export abstract class ProductImageRepository {
  abstract productExists(productId: string): Promise<boolean>;
  abstract findOne(productId: string, imageId: string): Promise<ProductImage | null>;
  /** Số dòng `product_images` của Sản phẩm (BR-CAT-29). */
  abstract countByProduct(productId: string): Promise<number>;
  abstract demotePrimary(productId: string, colorId: string | null): Promise<void>;
  abstract create(input: NewProductImage): Promise<ProductImage>;
  abstract update(imageId: string, changes: ProductImageChanges): Promise<ProductImage>;
  /** Số dòng đã xoá (0 khi ảnh không thuộc Sản phẩm). */
  abstract delete(productId: string, imageId: string): Promise<number>;
}
