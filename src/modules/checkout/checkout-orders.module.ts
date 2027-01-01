import { Module } from '@nestjs/common';
import { CheckoutService } from '#src/modules/checkout/services/checkout.service.js';
import { OrderSnapshotRepository } from '#src/modules/checkout/services/contracts/order-snapshot.repository.js';
import { PrismaOrderSnapshotRepository } from '#src/modules/checkout/data/prisma-order-snapshot.repository.js';

/**
 * Phần đọc đơn mà module khác cần. Tách khỏi `CheckoutModule` để tiến trình worker ghép được `OrderDirectory` mà không nạp
 * route, giỏ hàng hay idempotency của API.
 */
@Module({
  providers: [CheckoutService, PrismaOrderSnapshotRepository, { provide: OrderSnapshotRepository, useExisting: PrismaOrderSnapshotRepository }],
  exports: [CheckoutService],
})
export class CheckoutOrdersModule {}
