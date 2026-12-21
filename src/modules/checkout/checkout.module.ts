import { Module } from '@nestjs/common';
import { IdempotencyModule } from '#src/infrastructure/idempotency/idempotency.module.js';
import { AuthModule } from '#src/modules/auth/auth.module.js';
import { CatalogModule } from '#src/modules/catalog/catalog.module.js';
import { CheckoutCalculatorService } from '#src/modules/checkout/services/checkout-calculator.service.js';
import { CheckoutQuoteService } from '#src/modules/checkout/services/checkout-quote.service.js';
import { PlaceCodOrderService } from '#src/modules/checkout/services/place-cod-order.service.js';
import { CheckoutQuoteRepository } from '#src/modules/checkout/services/contracts/checkout-quote.repository.js';
import { OrderRepository } from '#src/modules/checkout/services/contracts/order.repository.js';
import { PrismaCheckoutQuoteRepository } from '#src/modules/checkout/data/prisma-checkout-quote.repository.js';
import { PrismaOrderRepository } from '#src/modules/checkout/data/prisma-order.repository.js';
import { CheckoutController } from '#src/modules/checkout/storefront/controllers/checkout.controller.js';
import { InventoryModule } from '#src/modules/inventory/inventory.module.js';
import { PaymentModule } from '#src/modules/payment/payment.module.js';
import { VoucherModule } from '#src/modules/voucher/voucher.module.js';

/** Tính thử và đặt đơn COD (ADR-0013). Đọc Catalog/Inventory/Voucher qua class công khai của từng module. */
@Module({
  imports: [AuthModule, IdempotencyModule, CatalogModule, InventoryModule, PaymentModule, VoucherModule],
  controllers: [CheckoutController],
  providers: [
    CheckoutCalculatorService,
    CheckoutQuoteService,
    PlaceCodOrderService,
    PrismaCheckoutQuoteRepository,
    PrismaOrderRepository,
    { provide: CheckoutQuoteRepository, useExisting: PrismaCheckoutQuoteRepository },
    { provide: OrderRepository, useExisting: PrismaOrderRepository },
  ],
})
export class CheckoutModule {}
