import { Module } from '@nestjs/common';
import { PassportModule } from '@nestjs/passport';
import { StorageModule } from '#src/infrastructure/storage/storage.module.js';
import { CatalogService } from '#src/modules/catalog/services/catalog.service.js';
import { PurchasableVariantRepository } from '#src/modules/catalog/services/contracts/purchasable-variant.repository.js';
import { CategoryModule } from '#src/modules/catalog/category/category.module.js';
import { PrismaPurchasableVariantRepository } from '#src/modules/catalog/data/prisma-purchasable-variant.repository.js';
import { AdminSalePriceController } from '#src/modules/catalog/pricing/admin/controllers/admin-sale-price.controller.js';
import { AdminSalePriceService } from '#src/modules/catalog/pricing/services/admin-sale-price.service.js';
import { SalePriceRepository } from '#src/modules/catalog/pricing/services/contracts/sale-price.repository.js';
import { PricingService } from '#src/modules/catalog/pricing/services/pricing.service.js';
import { PrismaSalePriceRepository } from '#src/modules/catalog/pricing/data/prisma-sale-price.repository.js';
import { AdminProductOptionController } from '#src/modules/catalog/product-option/admin/controllers/admin-product-option.controller.js';
import { ProductOptionRepository } from '#src/modules/catalog/product-option/services/contracts/product-option.repository.js';
import { ProductOptionService } from '#src/modules/catalog/product-option/services/product-option.service.js';
import { PrismaProductOptionRepository } from '#src/modules/catalog/product-option/data/prisma-product-option.repository.js';
import { ProductOptionController } from '#src/modules/catalog/product-option/storefront/controllers/product-option.controller.js';
import { AdminProductController } from '#src/modules/catalog/product/admin/controllers/admin-product.controller.js';
import { AdminProductImageService } from '#src/modules/catalog/product/services/admin-product-image.service.js';
import { AdminProductVariantService } from '#src/modules/catalog/product/services/admin-product-variant.service.js';
import { AdminProductService } from '#src/modules/catalog/product/services/admin-product.service.js';
import { ReadyToWearStatsService } from '#src/modules/catalog/product/services/ready-to-wear-stats.service.js';
import { ProductPublishStateService } from '#src/modules/catalog/product/services/product-publish-state.service.js';
import { ProductImageRepository } from '#src/modules/catalog/product/services/contracts/product-image.repository.js';
import { ProductStorefrontRepository } from '#src/modules/catalog/product/services/contracts/product-storefront.repository.js';
import { ProductRepository } from '#src/modules/catalog/product/services/contracts/product.repository.js';
import { ProductService } from '#src/modules/catalog/product/services/product.service.js';
import { PrismaProductImageRepository } from '#src/modules/catalog/product/data/prisma-product-image.repository.js';
import { PrismaProductStorefrontRepository } from '#src/modules/catalog/product/data/prisma-product-storefront.repository.js';
import { PrismaProductRepository } from '#src/modules/catalog/product/data/prisma-product.repository.js';
import { ProductController } from '#src/modules/catalog/product/storefront/controllers/product.controller.js';
import { AdminSizeChartController } from '#src/modules/catalog/size-chart/admin/controllers/admin-size-chart.controller.js';
import { SizeChartRepository } from '#src/modules/catalog/size-chart/services/contracts/size-chart.repository.js';
import { SizeChartService } from '#src/modules/catalog/size-chart/services/size-chart.service.js';
import { PrismaSizeChartRepository } from '#src/modules/catalog/size-chart/data/prisma-size-chart.repository.js';
import { SizeChartController } from '#src/modules/catalog/size-chart/storefront/controllers/size-chart.controller.js';
import { InventoryModule } from '#src/modules/inventory/inventory.module.js';

/**
 * Composition root cho product, product-option, size-chart và pricing; Category có Nest module riêng (`CategoryModule`).
 * `CatalogService` là provider duy nhất export cho module khác (cart, checkout).
 */
@Module({
  // PassportModule cấp AuthModuleOptions cho JwtAuthGuard (@Authorize); strategy 'jwt' do AuthModule đăng ký.
  imports: [PassportModule.register({}), StorageModule, CategoryModule, InventoryModule],
  controllers: [
    ProductController,
    SizeChartController,
    AdminProductController,
    ProductOptionController,
    AdminProductOptionController,
    AdminSizeChartController,
    AdminSalePriceController,
  ],
  providers: [
    CatalogService,
    ProductService,
    AdminProductService,
    AdminProductVariantService,
    AdminProductImageService,
    ReadyToWearStatsService,
    ProductPublishStateService,
    ProductOptionService,
    SizeChartService,
    PricingService,
    AdminSalePriceService,
    PrismaPurchasableVariantRepository,
    PrismaProductRepository,
    PrismaProductStorefrontRepository,
    PrismaProductImageRepository,
    PrismaProductOptionRepository,
    PrismaSizeChartRepository,
    PrismaSalePriceRepository,
    { provide: PurchasableVariantRepository, useExisting: PrismaPurchasableVariantRepository },
    { provide: ProductRepository, useExisting: PrismaProductRepository },
    { provide: ProductStorefrontRepository, useExisting: PrismaProductStorefrontRepository },
    { provide: ProductImageRepository, useExisting: PrismaProductImageRepository },
    { provide: ProductOptionRepository, useExisting: PrismaProductOptionRepository },
    { provide: SizeChartRepository, useExisting: PrismaSizeChartRepository },
    { provide: SalePriceRepository, useExisting: PrismaSalePriceRepository },
  ],
  exports: [CatalogService],
})
export class CatalogModule {}
