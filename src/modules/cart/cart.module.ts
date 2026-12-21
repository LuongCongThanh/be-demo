import { Module } from '@nestjs/common';
import { CartViewService } from '#src/modules/cart/services/cart-view.service.js';
import { CartService } from '#src/modules/cart/services/cart.service.js';
import { CartRepository } from '#src/modules/cart/services/contracts/cart.repository.js';
import { PrismaCartRepository } from '#src/modules/cart/data/prisma-cart.repository.js';
import { CartController } from '#src/modules/cart/storefront/controllers/cart.controller.js';
import { CatalogModule } from '#src/modules/catalog/catalog.module.js';
import { AuthModule } from '#src/modules/auth/auth.module.js';
import { InventoryModule } from '#src/modules/inventory/inventory.module.js';

/** Giỏ hàng của Khách hàng đã đăng nhập (BR-CRT-01, ADR 0027). Export `CartService` cho checkout bỏ dòng đã đặt khỏi giỏ (ADR 0009). */
@Module({
  imports: [CatalogModule, InventoryModule, AuthModule],
  controllers: [CartController],
  exports: [CartService],
  providers: [CartService, CartViewService, PrismaCartRepository, { provide: CartRepository, useExisting: PrismaCartRepository }],
})
export class CartModule {}
