import { Module } from '@nestjs/common';
import { PassportModule } from '@nestjs/passport';
import { StorageModule } from '#src/infrastructure/storage/storage.module.js';
import { CatalogService } from '#src/modules/catalog/application/catalog.service.js';
import { PurchasableVariantRepository } from '#src/modules/catalog/application/ports/purchasable-variant.repository.js';
import { CategoryModule } from '#src/modules/catalog/category/category.module.js';
import { PrismaPurchasableVariantRepository } from '#src/modules/catalog/infrastructure/prisma-purchasable-variant.repository.js';
import { AdminSalePriceController } from '#src/modules/catalog/pricing/admin/controllers/admin-sale-price.controller.js';
import { AdminSalePriceService } from '#src/modules/catalog/pricing/application/admin-sale-price.service.js';
import { SalePriceRepository } from '#src/modules/catalog/pricing/application/ports/sale-price.repository.js';
import { PricingService } from '#src/modules/catalog/pricing/application/pricing.service.js';
import { PrismaSalePriceRepository } from '#src/modules/catalog/pricing/infrastructure/prisma-sale-price.repository.js';
import { AdminProductOptionController } from '#src/modules/catalog/product-option/admin/controllers/admin-product-option.controller.js';
import { ProductOptionRepository } from '#src/modules/catalog/product-option/application/ports/product-option.repository.js';
import { ProductOptionService } from '#src/modules/catalog/product-option/application/product-option.service.js';
import { PrismaProductOptionRepository } from '#src/modules/catalog/product-option/infrastructure/prisma-product-option.repository.js';
import { ProductOptionController } from '#src/modules/catalog/product-option/storefront/controllers/product-option.controller.js';
import { AdminProductController } from '#src/modules/catalog/product/admin/controllers/admin-product.controller.js';
import { AdminProductImageService } from '#src/modules/catalog/product/application/admin-product-image.service.js';
import { AdminProductVariantService } from '#src/modules/catalog/product/application/admin-product-variant.service.js';
import { AdminProductService } from '#src/modules/catalog/product/application/admin-product.service.js';
import { ProductImageRepository } from '#src/modules/catalog/product/application/ports/product-image.repository.js';
import { ProductStorefrontRepository } from '#src/modules/catalog/product/application/ports/product-storefront.repository.js';
import { ProductRepository } from '#src/modules/catalog/product/application/ports/product.repository.js';
import { ProductService } from '#src/modules/catalog/product/application/product.service.js';
import { PrismaProductImageRepository } from '#src/modules/catalog/product/infrastructure/prisma-product-image.repository.js';
import { PrismaProductStorefrontRepository } from '#src/modules/catalog/product/infrastructure/prisma-product-storefront.repository.js';
import { PrismaProductRepository } from '#src/modules/catalog/product/infrastructure/prisma-product.repository.js';
import { ProductController } from '#src/modules/catalog/product/storefront/controllers/product.controller.js';
import { InventoryModule } from '#src/modules/inventory/inventory.module.js';

/**
 * Composition root cho product, product-option và pricing; Category có Nest module riêng (`CategoryModule`).
 * `CatalogService` là provider duy nhất export cho module khác (cart, checkout).
 */
@Module({
  // PassportModule cấp AuthModuleOptions cho JwtAuthGuard (@Authorize); strategy 'jwt' do IdentityModule đăng ký.
  imports: [PassportModule.register({}), StorageModule, CategoryModule, InventoryModule],
  controllers: [
    ProductController,
    AdminProductController,
    ProductOptionController,
    AdminProductOptionController,
    AdminSalePriceController,
  ],
  providers: [
    CatalogService,
    ProductService,
    AdminProductService,
    AdminProductVariantService,
    AdminProductImageService,
    ProductOptionService,
    PricingService,
    AdminSalePriceService,
    PrismaPurchasableVariantRepository,
    PrismaProductRepository,
    PrismaProductStorefrontRepository,
    PrismaProductImageRepository,
    PrismaProductOptionRepository,
    PrismaSalePriceRepository,
    { provide: PurchasableVariantRepository, useExisting: PrismaPurchasableVariantRepository },
    { provide: ProductRepository, useExisting: PrismaProductRepository },
    { provide: ProductStorefrontRepository, useExisting: PrismaProductStorefrontRepository },
    { provide: ProductImageRepository, useExisting: PrismaProductImageRepository },
    { provide: ProductOptionRepository, useExisting: PrismaProductOptionRepository },
    { provide: SalePriceRepository, useExisting: PrismaSalePriceRepository },
  ],
  exports: [CatalogService],
})
export class CatalogModule {}
