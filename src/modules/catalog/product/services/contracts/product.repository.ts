import type {
  Fit,
  GarmentType,
  Gender,
  Product,
  ProductStatus,
  ProductVariant,
  ProductWithDetails,
  VariantStatus,
  VariantWithOptions,
} from '#src/modules/catalog/product/models/product.model.js';
import type { SuitComponentState } from '#src/modules/catalog/product/models/product-offering.rules.js';
import type { SuitComponentLink } from '#src/modules/catalog/product/models/suit.rules.js';

export interface NewProduct {
  categoryId: string;
  name: string;
  slug: string;
  description?: string;
  weightGrams?: number | null;
  gender: Gender;
  readyToWearEnabled?: boolean;
  bespokeEnabled?: boolean;
  bespokePriceFrom?: bigint | null;
  garmentType?: GarmentType | null;
  fit?: Fit | null;
}

export type ProductChanges = Partial<Omit<NewProduct, 'slug'>> & {
  slug?: string;
  status?: ProductStatus;
  publishedAt?: Date;
};

export interface AdminProductFilter {
  categoryId?: string;
  status?: ProductStatus;
  q?: string;
}

export interface NewVariant {
  productId: string;
  sku: string;
  sizeId: string;
  colorId: string;
  price: number;
}

export interface VariantChanges {
  price?: number;
  status?: VariantStatus;
}

/**
 * Bảng `products` và `product_variants` cho Back-office. Tự tham gia giao dịch đang mở.
 * Trùng slug/SKU/size×màu khi ghi ném `ConflictError` với message hiện có.
 */
export abstract class ProductRepository {
  abstract findIdBySlug(slug: string): Promise<string | null>;
  abstract create(input: NewProduct): Promise<Product>;
  abstract findPage(filter: AdminProductFilter, skip: number, take: number): Promise<Product[]>;
  abstract count(filter: AdminProductFilter): Promise<number>;
  /**
   * Với `lockForUpdate`, khoá dòng `products` (`SELECT ... FOR UPDATE`) trước khi đọc, để các thao tác đổi điều kiện đăng
   * bán (BR-CAT-20.5) nối đuôi nhau; chỉ gọi trong `TransactionRunner.run()`.
   */
  abstract findById(id: string, options?: { lockForUpdate?: boolean }): Promise<Product | null>;
  /** Mọi Biến thể và ảnh, kể cả ARCHIVED. */
  abstract findWithDetails(id: string): Promise<AdminProductWithDetails | null>;
  abstract update(id: string, changes: ProductChanges): Promise<Product>;
  abstract findVariantIdBySku(sku: string): Promise<string | null>;
  abstract findVariantIdByOptions(productId: string, sizeId: string, colorId: string): Promise<string | null>;
  abstract createVariant(input: NewVariant): Promise<VariantWithOptions>;
  /** Với `lockForUpdate`, khoá dòng `product_variants` trước khi đọc; chỉ gọi trong `TransactionRunner.run()`. */
  abstract findVariant(productId: string, variantId: string, options?: { lockForUpdate?: boolean }): Promise<ProductVariant | null>;
  abstract findVariantWithOptions(variantId: string): Promise<VariantWithOptions>;
  abstract updateVariant(variantId: string, changes: VariantChanges): Promise<VariantWithOptions>;
  /**
   * Số đếm cho `PublishState`: Biến thể `ACTIVE` khi Hàng có sẵn bật, Vải đang hiện trong danh sách khi May đo bật
   * (BR-CAT-20.2, 20.3), trạng thái các món khi Bộ vest bật Hàng có sẵn (BR-CAT-26.3); Phương thức bán tắt thì trả 0 / rỗng
   * mà không đọc DB.
   */
  abstract publishCounts(product: PublishCountsInput): Promise<PublishCounts>;
  /**
   * Số ảnh khác nhau (theo `storageKey`) của Sản phẩm, ảnh chung hay theo màu (BR-CAT-29.1).
   * `excludeImageId`: đếm như thể ảnh đó đã bị xoá.
   */
  abstract countImages(productId: string, excludeImageId?: string): Promise<number>;
}

export interface PublishCountsInput {
  id: string;
  readyToWearEnabled: boolean;
  bespokeEnabled: boolean;
  garmentType: GarmentType | null;
}

export interface PublishCounts {
  activeVariants: number;
  visibleFabrics: number;
  /** Bộ vest bật Hàng có sẵn: các món đã liên kết (BR-CAT-26.3); rỗng với Sản phẩm khác. */
  suitComponents: SuitComponentState[];
}

/**
 * Chi tiết Back-office: thêm id Vải trong danh sách của Sản phẩm (BR-CAT-25.2), kể cả Vải ẩn, và các món của Bộ vest
 * (BR-CAT-26.2).
 */
export type AdminProductWithDetails = ProductWithDetails & { fabricIds: string[]; suitComponents: SuitComponentLink[] };
