/** Cùng giá trị và thứ tự với enum Prisma (`infrastructure/product-prisma.ts` kiểm lúc biên dịch). */
export const ProductStatus = { DRAFT: 'DRAFT', ACTIVE: 'ACTIVE', ARCHIVED: 'ARCHIVED' } as const;
export type ProductStatus = (typeof ProductStatus)[keyof typeof ProductStatus];

export const VariantStatus = { ACTIVE: 'ACTIVE', ARCHIVED: 'ARCHIVED' } as const;
export type VariantStatus = (typeof VariantStatus)[keyof typeof VariantStatus];

export const Gender = { MEN: 'MEN', WOMEN: 'WOMEN', KIDS: 'KIDS', UNISEX: 'UNISEX' } as const;
export type Gender = (typeof Gender)[keyof typeof Gender];

export const GarmentType = { JACKET: 'JACKET', TROUSERS: 'TROUSERS', WAISTCOAT: 'WAISTCOAT', SHIRT: 'SHIRT', SUIT: 'SUIT' } as const;
export type GarmentType = (typeof GarmentType)[keyof typeof GarmentType];

export const Fit = { SLIM: 'SLIM', REGULAR: 'REGULAR', LOOSE: 'LOOSE' } as const;
export type Fit = (typeof Fit)[keyof typeof Fit];

export interface Product {
  id: string;
  categoryId: string;
  name: string;
  slug: string;
  description: string | null;
  /** `null` khi Nháp chưa nhập (BR-CAT-28); > 0 khi có. */
  weightGrams: number | null;
  gender: Gender;
  garmentType: GarmentType | null;
  fit: Fit | null;
  status: ProductStatus;
  readyToWearEnabled: boolean;
  bespokeEnabled: boolean;
  /** Giá từ của May đo, VND số nguyên > 0; `null` khi chưa nhập. */
  bespokePriceFrom: bigint | null;
  publishedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

/** Tiền là `bigint` (VND số nguyên) như trong DB; mapper đổi sang `number` khi trả JSON. */
export interface ProductVariant {
  id: string;
  productId: string;
  sku: string;
  sizeId: string;
  colorId: string;
  price: bigint;
  status: VariantStatus;
  createdAt: Date;
  updatedAt: Date;
}

/** Biến thể kèm tên size/màu để FE không phải tra thêm. */
export type VariantWithOptions = ProductVariant & {
  size: { id: string; code: string; name: string };
  color: { id: string; code: string; name: string; hex: string };
};

export interface ProductImage {
  id: string;
  productId: string;
  /** `null` = ảnh chung của Sản phẩm, không thuộc màu nào. */
  colorId: string | null;
  storageKey: string;
  altText: string | null;
  sortOrder: number;
  isPrimary: boolean;
  createdAt: Date;
}

export type ProductWithDetails = Product & { variants: VariantWithOptions[]; images: ProductImage[] };
