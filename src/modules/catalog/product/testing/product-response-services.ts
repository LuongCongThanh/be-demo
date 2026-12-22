import type { ImageStorage } from '#src/infrastructure/storage/storage.port.js';
import { toAdminProductDetailResponse } from '#src/modules/catalog/product/admin/mappers/admin-product-detail.mapper.js';
import { toImageResponse } from '#src/modules/catalog/product/api/mappers/product-image.mapper.js';
import { toProductResponse } from '#src/modules/catalog/product/api/mappers/product-offering.mapper.js';
import { toVariantResponse } from '#src/modules/catalog/product/api/mappers/variant-response.mapper.js';
import type { AdminProductImageService } from '#src/modules/catalog/product/services/admin-product-image.service.js';
import type { AdminProductVariantService } from '#src/modules/catalog/product/services/admin-product-variant.service.js';
import type { AdminProductService } from '#src/modules/catalog/product/services/admin-product.service.js';
import type { ProductService } from '#src/modules/catalog/product/services/product.service.js';
import { toStorefrontProductDetailResponse } from '#src/modules/catalog/product/storefront/mappers/product-detail.mapper.js';

interface ProductServices {
  product: ProductService;
  admin: AdminProductService;
  variants: AdminProductVariantService;
  images: AdminProductImageService;
}

/**
 * Service kèm đúng mapper controller gọi, để spec assert trên response như trước Ticket 123 (service trả kiểu thuần,
 * controller map). Mỗi hàm chỉ là `mapper(await service.x(...))`.
 */
type Args<F extends (...args: never[]) => unknown> = Parameters<F>;

/** Actor của mọi lần ghi Back-office trong spec (ticket 89); assert audit so với hằng này. */
export const PRODUCT_TEST_ACTOR = '00000000-0000-4000-8000-0000000000ad';

export function productResponseServices({ product, admin, variants, images }: ProductServices, storage: ImageStorage, actor = PRODUCT_TEST_ACTOR) {
  return {
    product: {
      assertFabricHideAllowed: (fabricId: string) => product.assertFabricHideAllowed(fabricId),
      findOne: async (id: string) => toStorefrontProductDetailResponse(await product.findOne(id), storage),
      findOneBySlug: async (slug: string) => toStorefrontProductDetailResponse(await product.findOneBySlug(slug), storage),
      findAllVariants: async (...args: Parameters<ProductService['findAllVariants']>) => {
        const page = await product.findAllVariants(...args);
        return { ...page, data: page.data.map(toVariantResponse) };
      },
      findOneVariant: async (...args: Parameters<ProductService['findOneVariant']>) => toVariantResponse(await product.findOneVariant(...args)),
    },
    admin: {
      create: async (input: Args<AdminProductService['create']>[0]) => toProductResponse(await admin.create(input, actor)),
      findAll: async (...args: Parameters<AdminProductService['findAll']>) => {
        const page = await admin.findAll(...args);
        return { ...page, data: page.data.map((item) => toProductResponse(item)) };
      },
      findOne: async (id: string) => toAdminProductDetailResponse(await admin.findOne(id), storage),
      update: async (id: string, dto: Args<AdminProductService['update']>[1]) => toProductResponse(await admin.update(id, dto, actor)),
      archive: async (id: string) => toProductResponse(await admin.archive(id, actor)),
      unarchive: async (id: string) => toProductResponse(await admin.unarchive(id, actor)),
    },
    variants: {
      createVariant: async (productId: string, dto: Args<AdminProductVariantService['createVariant']>[1]) =>
        toVariantResponse(await variants.createVariant(productId, dto, actor)),
      updateVariant: async (productId: string, variantId: string, dto: Args<AdminProductVariantService['updateVariant']>[2]) =>
        toVariantResponse(await variants.updateVariant(productId, variantId, dto, actor)),
      setVariantStatus: async (productId: string, variantId: string, status: Args<AdminProductVariantService['setVariantStatus']>[2]) =>
        toVariantResponse(await variants.setVariantStatus(productId, variantId, status, actor)),
    },
    images: {
      presign: (...args: Parameters<AdminProductImageService['presign']>) => images.presign(...args),
      create: async (productId: string, dto: Args<AdminProductImageService['create']>[1]) =>
        toImageResponse(await images.create(productId, dto, actor), storage),
      update: async (productId: string, imageId: string, dto: Args<AdminProductImageService['update']>[2]) =>
        toImageResponse(await images.update(productId, imageId, dto, actor), storage),
      remove: (productId: string, imageId: string) => images.remove(productId, imageId, actor),
    },
  };
}

export type ProductResponseServices = ReturnType<typeof productResponseServices>;
