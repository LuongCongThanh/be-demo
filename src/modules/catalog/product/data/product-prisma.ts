import type { Prisma } from '#src/generated/prisma/client.js';
import type {
  Fit as PrismaFit,
  GarmentType as PrismaGarmentType,
  Gender as PrismaGender,
  ProductStatus as PrismaProductStatus,
  VariantStatus as PrismaVariantStatus,
} from '#src/generated/prisma/enums.js';
import type { Fit, GarmentType, Gender, ProductStatus, VariantStatus } from '#src/modules/catalog/product/models/product.model.js';

/** Include chung cho mọi chỗ trả biến thể: kèm tên size/màu để FE không phải tra thêm. */
export const VARIANT_INCLUDE = {
  size: { select: { id: true, code: true, name: true } },
  color: { select: { id: true, code: true, name: true, hex: true } },
} as const satisfies Prisma.ProductVariantInclude;

/** Thứ tự cố định của biến thể và ảnh trong trang chi tiết (admin và storefront). */
export const VARIANT_ORDER = [{ createdAt: 'asc' }, { id: 'asc' }] as const satisfies Prisma.ProductVariantOrderByWithRelationInput[];
export const IMAGE_ORDER = [
  { colorId: { sort: 'asc', nulls: 'first' } },
  { sortOrder: 'asc' },
  { id: 'asc' },
] as const satisfies Prisma.ProductImageOrderByWithRelationInput[];

type SameValues<A, B> = [A] extends [B] ? ([B] extends [A] ? true : false) : false;
/** Lỗi biên dịch khi enum Prisma và const trong domain (dùng cho DTO/Swagger) lệch nhau. */
export const enumsMatchPrisma: [
  SameValues<PrismaGender, Gender>,
  SameValues<PrismaGarmentType, GarmentType>,
  SameValues<PrismaFit, Fit>,
  SameValues<PrismaProductStatus, ProductStatus>,
  SameValues<PrismaVariantStatus, VariantStatus>,
] = [true, true, true, true, true];
