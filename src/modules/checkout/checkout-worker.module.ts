import { Module } from '@nestjs/common';
import { OutboxWorkerModule } from '#src/infrastructure/outbox/outbox-worker.module.js';
import { FulfillmentModule } from '#src/modules/fulfillment/fulfillment.module.js';
import { InventoryModule } from '#src/modules/inventory/inventory.module.js';
import { PaymentModule } from '#src/modules/payment/payment.module.js';
import { ReturnsRefundsModule } from '#src/modules/returns-refunds/returns-refunds.module.js';
import { HandoverCompletionService } from '#src/modules/checkout/services/handover-completion.service.js';
import { OrderCompletionService } from '#src/modules/checkout/services/order-completion.service.js';
import { ShipmentCancellationService } from '#src/modules/checkout/services/shipment-cancellation.service.js';
import { ShipmentEventApplicationService } from '#src/modules/checkout/services/shipment-event-application.service.js';
import { ShipmentReconciliationService } from '#src/modules/checkout/services/shipment-reconciliation.service.js';
import { AdminOrderRepository } from '#src/modules/checkout/services/contracts/admin-order.repository.js';
import { OrderFlagRepository } from '#src/modules/checkout/services/contracts/order-flag.repository.js';
import { PrismaAdminOrderRepository } from '#src/modules/checkout/data/prisma-admin-order.repository.js';
import { PrismaOrderFlagRepository } from '#src/modules/checkout/data/prisma-order-flag.repository.js';

/**
 * Phần `checkout` chạy trong tiến trình worker (ADR 0003): consumer tạo Vận đơn GHN và chuyển T10 (Ticket 32), job áp
 * dụng sự kiện GHN vào đơn (T11, T12, Cờ) và Đối soát 15 phút (Ticket 128), huỷ Vận đơn sau T14 và job Hoàn tất mỗi giờ (T13, Ticket 33). Tách khỏi
 * `CheckoutModule` để worker không nạp route, auth hay idempotency của API.
 */
@Module({
  imports: [OutboxWorkerModule, FulfillmentModule, InventoryModule, PaymentModule, ReturnsRefundsModule],
  providers: [
    HandoverCompletionService,
    ShipmentEventApplicationService,
    ShipmentReconciliationService,
    ShipmentCancellationService,
    OrderCompletionService,
    PrismaAdminOrderRepository,
    { provide: AdminOrderRepository, useExisting: PrismaAdminOrderRepository },
    PrismaOrderFlagRepository,
    { provide: OrderFlagRepository, useExisting: PrismaOrderFlagRepository },
  ],
})
export class CheckoutWorkerModule {}
