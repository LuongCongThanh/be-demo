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
export function productResponseServices({ product, admin, variants, images }: ProductServices, storage: ImageStorage) {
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
      create: async (...args: Parameters<AdminProductService['create']>) => toProductResponse(await admin.create(...args)),
      findAll: async (...args: Parameters<AdminProductService['findAll']>) => {
        const page = await admin.findAll(...args);
        return { ...page, data: page.data.map((item) => toProductResponse(item)) };
      },
      findOne: async (id: string) => toAdminProductDetailResponse(await admin.findOne(id), storage),
      update: async (...args: Parameters<AdminProductService['update']>) => toProductResponse(await admin.update(...args)),
      archive: async (id: string) => toProductResponse(await admin.archive(id)),
      unarchive: async (id: string) => toProductResponse(await admin.unarchive(id)),
    },
    variants: {
      createVariant: async (...args: Parameters<AdminProductVariantService['createVariant']>) =>
        toVariantResponse(await variants.createVariant(...args)),
      updateVariant: async (...args: Parameters<AdminProductVariantService['updateVariant']>) =>
        toVariantResponse(await variants.updateVariant(...args)),
      setVariantStatus: async (...args: Parameters<AdminProductVariantService['setVariantStatus']>) =>
        toVariantResponse(await variants.setVariantStatus(...args)),
    },
    images: {
      presign: (...args: Parameters<AdminProductImageService['presign']>) => images.presign(...args),
      create: async (...args: Parameters<AdminProductImageService['create']>) => toImageResponse(await images.create(...args), storage),
      update: async (...args: Parameters<AdminProductImageService['update']>) => toImageResponse(await images.update(...args), storage),
      remove: (...args: Parameters<AdminProductImageService['remove']>) => images.remove(...args),
    },
  };
}

export type ProductResponseServices = ReturnType<typeof productResponseServices>;
