import { Global, Module } from '@nestjs/common';
import { CheckoutOrdersModule } from '#src/modules/checkout/checkout-orders.module.js';
import { CheckoutService } from '#src/modules/checkout/services/checkout.service.js';
import { OrderDirectory } from '#src/modules/returns-refunds/services/contracts/order-directory.port.js';

/**
 * Composition root ghép Port `OrderDirectory` của `returns-refunds` vào `CheckoutService` (theo mẫu ADR 0026, ADR 0035).
 * `checkout` gọi `returns-refunds` cho guard T13, nên `returns-refunds` không import ngược `checkout`. `@Global` để
 * `ReturnsRefundsModule` nhận Port ở cả API và worker.
 */
@Global()
@Module({
  imports: [CheckoutOrdersModule],
  providers: [
    {
      provide: OrderDirectory,
      useFactory: (checkout: CheckoutService): OrderDirectory => ({
        lock: (orderId) => checkout.lockOrder(orderId),
        find: (orderId) => checkout.findOrder(orderId),
        orderNumbersOf: (orderIds) => checkout.orderNumbersOf(orderIds),
      }),
      inject: [CheckoutService],
    },
  ],
  exports: [OrderDirectory],
})
export class OrderDirectoryModule {}
