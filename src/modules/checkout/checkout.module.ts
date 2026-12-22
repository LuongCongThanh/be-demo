import { Module } from '@nestjs/common';
import { IdempotencyModule } from '#src/infrastructure/idempotency/idempotency.module.js';
import { AuthModule } from '#src/modules/auth/auth.module.js';
import { CartModule } from '#src/modules/cart/cart.module.js';
import { CatalogModule } from '#src/modules/catalog/catalog.module.js';
import { BuyerOrdersService } from '#src/modules/checkout/services/buyer-orders.service.js';
import { CheckoutCalculatorService } from '#src/modules/checkout/services/checkout-calculator.service.js';
import { CheckoutQuoteService } from '#src/modules/checkout/services/checkout-quote.service.js';
import { PlaceCodOrderService } from '#src/modules/checkout/services/place-cod-order.service.js';
import { BuyerOrderRepository } from '#src/modules/checkout/services/contracts/buyer-order.repository.js';
import { CheckoutQuoteRepository } from '#src/modules/checkout/services/contracts/checkout-quote.repository.js';
import { OrderNumberGenerator } from '#src/modules/checkout/services/contracts/order-number.port.js';
import { OrderRepository } from '#src/modules/checkout/services/contracts/order.repository.js';
import { PrismaBuyerOrderRepository } from '#src/modules/checkout/data/prisma-buyer-order.repository.js';
import { PrismaCheckoutQuoteRepository } from '#src/modules/checkout/data/prisma-checkout-quote.repository.js';
import { PrismaOrderRepository } from '#src/modules/checkout/data/prisma-order.repository.js';
import { RandomOrderNumberGenerator } from '#src/modules/checkout/data/random-order-number.generator.js';
import { BuyerOrdersController } from '#src/modules/checkout/storefront/controllers/buyer-orders.controller.js';
import { CheckoutController } from '#src/modules/checkout/storefront/controllers/checkout.controller.js';
import { InventoryModule } from '#src/modules/inventory/inventory.module.js';
import { VoucherModule } from '#src/modules/voucher/voucher.module.js';

/** Tính thử và đặt đơn COD (ADR-0013); Khách hàng xem và huỷ đơn của mình. Gọi Cart/Catalog/Inventory/Voucher qua class công khai của từng module. */
@Module({
  imports: [AuthModule, IdempotencyModule, CartModule, CatalogModule, InventoryModule, VoucherModule],
  controllers: [CheckoutController, BuyerOrdersController],
  providers: [
    CheckoutCalculatorService,
    CheckoutQuoteService,
    PlaceCodOrderService,
    BuyerOrdersService,
    PrismaBuyerOrderRepository,
    { provide: BuyerOrderRepository, useExisting: PrismaBuyerOrderRepository },
    PrismaCheckoutQuoteRepository,
    PrismaOrderRepository,
    { provide: CheckoutQuoteRepository, useExisting: PrismaCheckoutQuoteRepository },
    { provide: OrderRepository, useExisting: PrismaOrderRepository },
    { provide: OrderNumberGenerator, useClass: RandomOrderNumberGenerator },
  ],
})
export class CheckoutModule {}
