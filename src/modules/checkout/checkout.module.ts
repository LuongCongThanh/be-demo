import { Module } from '@nestjs/common';
import { AuditModule } from '#src/infrastructure/audit/audit.module.js';
import { DataAccessLogModule } from '#src/infrastructure/data-access-log/data-access-log.module.js';
import { IdempotencyModule } from '#src/infrastructure/idempotency/idempotency.module.js';
import { AuthModule } from '#src/modules/auth/auth.module.js';
import { CartModule } from '#src/modules/cart/cart.module.js';
import { CatalogModule } from '#src/modules/catalog/catalog.module.js';
import { FulfillmentModule } from '#src/modules/fulfillment/fulfillment.module.js';
import { AdminOrdersService } from '#src/modules/checkout/services/admin-orders.service.js';
import { StaffOrderTransitionsService } from '#src/modules/checkout/services/staff-order-transitions.service.js';
import { OrderHandoverService } from '#src/modules/checkout/services/order-handover.service.js';
import { GhnWardMappingsService } from '#src/modules/checkout/services/ghn-ward-mappings.service.js';
import { BuyerOrdersService } from '#src/modules/checkout/services/buyer-orders.service.js';
import { CheckoutCalculatorService } from '#src/modules/checkout/services/checkout-calculator.service.js';
import { CheckoutQuoteService } from '#src/modules/checkout/services/checkout-quote.service.js';
import { PlaceCodOrderService } from '#src/modules/checkout/services/place-cod-order.service.js';
import { AdminOrderRepository } from '#src/modules/checkout/services/contracts/admin-order.repository.js';
import { BuyerOrderRepository } from '#src/modules/checkout/services/contracts/buyer-order.repository.js';
import { CheckoutQuoteRepository } from '#src/modules/checkout/services/contracts/checkout-quote.repository.js';
import { OrderFlagRepository } from '#src/modules/checkout/services/contracts/order-flag.repository.js';
import { OrderNumberGenerator } from '#src/modules/checkout/services/contracts/order-number.port.js';
import { OrderRepository } from '#src/modules/checkout/services/contracts/order.repository.js';
import { PrismaAdminOrderRepository } from '#src/modules/checkout/data/prisma-admin-order.repository.js';
import { PrismaBuyerOrderRepository } from '#src/modules/checkout/data/prisma-buyer-order.repository.js';
import { PrismaCheckoutQuoteRepository } from '#src/modules/checkout/data/prisma-checkout-quote.repository.js';
import { PrismaOrderFlagRepository } from '#src/modules/checkout/data/prisma-order-flag.repository.js';
import { PrismaOrderRepository } from '#src/modules/checkout/data/prisma-order.repository.js';
import { RandomOrderNumberGenerator } from '#src/modules/checkout/data/random-order-number.generator.js';
import { AdminGhnWardMappingsController } from '#src/modules/checkout/admin/controllers/admin-ghn-ward-mappings.controller.js';
import { AdminOrdersController } from '#src/modules/checkout/admin/controllers/admin-orders.controller.js';
import { BuyerOrdersController } from '#src/modules/checkout/storefront/controllers/buyer-orders.controller.js';
import { CheckoutController } from '#src/modules/checkout/storefront/controllers/checkout.controller.js';
import { InventoryModule } from '#src/modules/inventory/inventory.module.js';
import { PaymentModule } from '#src/modules/payment/payment.module.js';
import { UserProfileModule } from '#src/modules/user-profile/user-profile.module.js';
import { VoucherModule } from '#src/modules/voucher/voucher.module.js';

/**
 * Tính thử và đặt đơn COD (ADR-0013); Khách hàng xem và huỷ đơn của mình; Quản lý shop xem và xử lý đơn COD trên
 * back-office (Ticket 53) và bàn giao cho GHN (Ticket 32; phần worker ở `CheckoutWorkerModule`); Admin ánh xạ phường/xã
 * sang GHN (Ticket 129). Gọi Cart/Catalog/Inventory/Voucher/User-profile/Payment/Fulfillment qua class công khai của từng module.
 */
@Module({
  imports: [
    AuthModule,
    AuditModule,
    DataAccessLogModule,
    IdempotencyModule,
    CartModule,
    CatalogModule,
    InventoryModule,
    PaymentModule,
    VoucherModule,
    UserProfileModule,
    FulfillmentModule,
  ],
  controllers: [CheckoutController, BuyerOrdersController, AdminOrdersController, AdminGhnWardMappingsController],
  providers: [
    CheckoutCalculatorService,
    CheckoutQuoteService,
    PlaceCodOrderService,
    BuyerOrdersService,
    AdminOrdersService,
    StaffOrderTransitionsService,
    OrderHandoverService,
    GhnWardMappingsService,
    PrismaOrderFlagRepository,
    { provide: OrderFlagRepository, useExisting: PrismaOrderFlagRepository },
    PrismaAdminOrderRepository,
    { provide: AdminOrderRepository, useExisting: PrismaAdminOrderRepository },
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
