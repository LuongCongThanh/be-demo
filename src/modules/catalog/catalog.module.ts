import { Module } from '@nestjs/common';
import { AuditModule } from '#src/infrastructure/audit/audit.module.js';
import { PassportModule } from '@nestjs/passport';
import { StorageModule } from '#src/infrastructure/storage/storage.module.js';
import { CatalogService } from '#src/modules/catalog/services/catalog.service.js';
import { PurchasableVariantRepository } from '#src/modules/catalog/services/contracts/purchasable-variant.repository.js';
import { CategoryModule } from '#src/modules/catalog/category/category.module.js';
import { AdminFabricImageController } from '#src/modules/catalog/fabric/admin/controllers/admin-fabric-image.controller.js';
import { AdminFabricController } from '#src/modules/catalog/fabric/admin/controllers/admin-fabric.controller.js';
import { PrismaFabricRepository } from '#src/modules/catalog/fabric/data/prisma-fabric.repository.js';
import { FabricRepository } from '#src/modules/catalog/fabric/services/contracts/fabric.repository.js';
import { FabricImageService } from '#src/modules/catalog/fabric/services/fabric-image.service.js';
import { FabricService } from '#src/modules/catalog/fabric/services/fabric.service.js';
import { FabricController } from '#src/modules/catalog/fabric/storefront/controllers/fabric.controller.js';
import { PrismaPurchasableVariantRepository } from '#src/modules/catalog/data/prisma-purchasable-variant.repository.js';
import { PrismaVariantCardRepository } from '#src/modules/catalog/data/prisma-variant-card.repository.js';
import { VariantCardRepository } from '#src/modules/catalog/services/contracts/variant-card.repository.js';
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
import { AdminProductFabricController } from '#src/modules/catalog/product/admin/controllers/admin-product-fabric.controller.js';
import { AdminProductController } from '#src/modules/catalog/product/admin/controllers/admin-product.controller.js';
import { AdminSuitComponentController } from '#src/modules/catalog/product/admin/controllers/admin-suit-component.controller.js';
import { StorefrontSuitService } from '#src/modules/catalog/product/services/storefront-suit.service.js';
import { AdminSuitService } from '#src/modules/catalog/product/services/admin-suit.service.js';
import { PrismaSuitComponentRepository } from '#src/modules/catalog/product/data/prisma-suit-component.repository.js';
import { SuitComponentRepository } from '#src/modules/catalog/product/services/contracts/suit-component.repository.js';
import { AdminProductFabricService } from '#src/modules/catalog/product/services/admin-product-fabric.service.js';
import { AdminProductImageService } from '#src/modules/catalog/product/services/admin-product-image.service.js';
import { AdminProductVariantService } from '#src/modules/catalog/product/services/admin-product-variant.service.js';
import { AdminProductService } from '#src/modules/catalog/product/services/admin-product.service.js';
import { ProductFabricRepository } from '#src/modules/catalog/product/services/contracts/product-fabric.repository.js';
import { ProductImageRepository } from '#src/modules/catalog/product/services/contracts/product-image.repository.js';
import { ProductStorefrontRepository } from '#src/modules/catalog/product/services/contracts/product-storefront.repository.js';
import { ProductRepository } from '#src/modules/catalog/product/services/contracts/product.repository.js';
import { ProductService } from '#src/modules/catalog/product/services/product.service.js';
import { StorefrontProductListService } from '#src/modules/catalog/product/services/storefront-product-list.service.js';
import { ReadyToWearStatsService } from '#src/modules/catalog/product/services/ready-to-wear-stats.service.js';
import { ProductPublishStateService } from '#src/modules/catalog/product/services/product-publish-state.service.js';
import { PrismaProductFabricRepository } from '#src/modules/catalog/product/data/prisma-product-fabric.repository.js';
import { PrismaProductImageRepository } from '#src/modules/catalog/product/data/prisma-product-image.repository.js';
import { PrismaProductStorefrontRepository } from '#src/modules/catalog/product/data/prisma-product-storefront.repository.js';
import { PrismaProductRepository } from '#src/modules/catalog/product/data/prisma-product.repository.js';
import { ProductController } from '#src/modules/catalog/product/storefront/controllers/product.controller.js';
import { AdminSizeChartController } from '#src/modules/catalog/size-chart/admin/controllers/admin-size-chart.controller.js';
import { SizeChartRepository } from '#src/modules/catalog/size-chart/services/contracts/size-chart.repository.js';
import { SizeChartService } from '#src/modules/catalog/size-chart/services/size-chart.service.js';
import { PrismaSizeChartRepository } from '#src/modules/catalog/size-chart/data/prisma-size-chart.repository.js';
import { SizeChartController } from '#src/modules/catalog/size-chart/storefront/controllers/size-chart.controller.js';
import {
  AdminCollarStyleController,
  AdminLapelStyleController,
} from '#src/modules/catalog/style-option/admin/controllers/admin-style-option.controller.js';
import { PrismaStyleOptionRepository } from '#src/modules/catalog/style-option/data/prisma-style-option.repository.js';
import { StyleOptionRepository } from '#src/modules/catalog/style-option/services/contracts/style-option.repository.js';
import { StyleOptionImageService } from '#src/modules/catalog/style-option/services/style-option-image.service.js';
import { StyleOptionService } from '#src/modules/catalog/style-option/services/style-option.service.js';
import { InventoryModule } from '#src/modules/inventory/inventory.module.js';

/**
 * Composition root cho product, product-option, size-chart, fabric, style-option và pricing; Category có Nest module riêng (`CategoryModule`).
 * `CatalogService` là provider duy nhất export cho module khác (cart, checkout).
 */
@Module({
  // PassportModule cấp AuthModuleOptions cho JwtAuthGuard (@Authorize); strategy 'jwt' do AuthModule đăng ký.
  imports: [PassportModule.register({}), StorageModule, AuditModule, CategoryModule, InventoryModule],
  controllers: [
    ProductController,
    SizeChartController,
    AdminProductController,
    AdminProductFabricController,
    AdminSuitComponentController,
    ProductOptionController,
    AdminProductOptionController,
    AdminSizeChartController,
    AdminSalePriceController,
    FabricController,
    AdminFabricController,
    AdminFabricImageController,
    AdminLapelStyleController,
    AdminCollarStyleController,
  ],
  providers: [
    CatalogService,
    ProductService,
    AdminProductService,
    AdminProductVariantService,
    AdminProductImageService,
    AdminProductFabricService,
    AdminSuitService,
    StorefrontSuitService,
    StorefrontProductListService,
    ReadyToWearStatsService,
    ProductPublishStateService,
    ProductOptionService,
    SizeChartService,
    PricingService,
    AdminSalePriceService,
    FabricService,
    FabricImageService,
    StyleOptionService,
    StyleOptionImageService,
    PrismaPurchasableVariantRepository,
    PrismaVariantCardRepository,
    PrismaProductRepository,
    PrismaProductStorefrontRepository,
    PrismaProductImageRepository,
    PrismaProductFabricRepository,
    PrismaSuitComponentRepository,
    PrismaProductOptionRepository,
    PrismaSizeChartRepository,
    PrismaSalePriceRepository,
    PrismaFabricRepository,
    PrismaStyleOptionRepository,
    { provide: PurchasableVariantRepository, useExisting: PrismaPurchasableVariantRepository },
    { provide: VariantCardRepository, useExisting: PrismaVariantCardRepository },
    { provide: ProductRepository, useExisting: PrismaProductRepository },
    { provide: ProductStorefrontRepository, useExisting: PrismaProductStorefrontRepository },
    { provide: ProductImageRepository, useExisting: PrismaProductImageRepository },
    { provide: ProductFabricRepository, useExisting: PrismaProductFabricRepository },
    { provide: SuitComponentRepository, useExisting: PrismaSuitComponentRepository },
    { provide: ProductOptionRepository, useExisting: PrismaProductOptionRepository },
    { provide: SizeChartRepository, useExisting: PrismaSizeChartRepository },
    { provide: SalePriceRepository, useExisting: PrismaSalePriceRepository },
    { provide: FabricRepository, useExisting: PrismaFabricRepository },
    { provide: StyleOptionRepository, useExisting: PrismaStyleOptionRepository },
  ],
  exports: [CatalogService],
})
export class CatalogModule {}
