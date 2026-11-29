import { Module } from '@nestjs/common';
import { CartMergeService } from '#src/modules/cart/application/cart-merge.service.js';
import { CartViewService } from '#src/modules/cart/application/cart-view.service.js';
import { CartService } from '#src/modules/cart/application/cart.service.js';
import { CartRepository } from '#src/modules/cart/application/ports/cart.repository.js';
import { PrismaCartRepository } from '#src/modules/cart/infrastructure/prisma-cart.repository.js';
import { CartController } from '#src/modules/cart/storefront/controllers/cart.controller.js';
import { CatalogModule } from '#src/modules/catalog/catalog.module.js';
import { IdentityModule } from '#src/modules/identity/identity.module.js';
import { InventoryModule } from '#src/modules/inventory/inventory.module.js';

/** Giỏ hàng Khách hàng và Khách vãng lai. Không module nào gọi cart nên không export gì. */
@Module({
  imports: [CatalogModule, InventoryModule, IdentityModule],
  controllers: [CartController],
  providers: [
    CartService,
    CartMergeService,
    CartViewService,
    PrismaCartRepository,
    { provide: CartRepository, useExisting: PrismaCartRepository },
  ],
})
export class CartModule {}
