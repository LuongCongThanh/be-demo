import { Module } from '@nestjs/common';
import { AuditModule } from '#src/infrastructure/audit/audit.module.js';
import { AuthModule } from '#src/modules/auth/auth.module.js';
import { InventoryModule } from '#src/modules/inventory/inventory.module.js';
import { PaymentModule } from '#src/modules/payment/payment.module.js';
import { AdminOrderReturnsController } from '#src/modules/returns-refunds/admin/controllers/admin-order-returns.controller.js';
import { AdminRefundsController } from '#src/modules/returns-refunds/admin/controllers/admin-refunds.controller.js';
import { AdminReturnsController } from '#src/modules/returns-refunds/admin/controllers/admin-returns.controller.js';
import { PrismaRefundRepository } from '#src/modules/returns-refunds/data/prisma-refund.repository.js';
import { PrismaReturnRepository } from '#src/modules/returns-refunds/data/prisma-return.repository.js';
import { RefundRepository } from '#src/modules/returns-refunds/services/contracts/refund.repository.js';
import { ReturnRepository } from '#src/modules/returns-refunds/services/contracts/return.repository.js';
import { RefundRequestsService } from '#src/modules/returns-refunds/services/refund-requests.service.js';
import { RefundsService } from '#src/modules/returns-refunds/services/refunds.service.js';
import { ReturnDecisionService } from '#src/modules/returns-refunds/services/return-decision.service.js';
import { ReturnRequestsService } from '#src/modules/returns-refunds/services/return-requests.service.js';
import { ReturnsRefundsService } from '#src/modules/returns-refunds/services/returns-refunds.service.js';

/**
 * Đổi trả và Hoàn tiền thủ công (refunds-returns.md, Ticket 34). Đọc đơn qua Port `OrderDirectory`, ghép ở
 * `src/composition/order-directory.module.ts`. Chỉ export `ReturnsRefundsService`.
 */
@Module({
  imports: [AuthModule, AuditModule, InventoryModule, PaymentModule],
  controllers: [AdminOrderReturnsController, AdminReturnsController, AdminRefundsController],
  providers: [
    ReturnsRefundsService,
    ReturnRequestsService,
    ReturnDecisionService,
    RefundRequestsService,
    RefundsService,
    PrismaReturnRepository,
    PrismaRefundRepository,
    { provide: ReturnRepository, useExisting: PrismaReturnRepository },
    { provide: RefundRepository, useExisting: PrismaRefundRepository },
  ],
  exports: [ReturnsRefundsService],
})
export class ReturnsRefundsModule {}
