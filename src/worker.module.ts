import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { ConsentEvidenceModule } from '#src/composition/consent-evidence.module.js';
import { InventoryDirectoriesModule } from '#src/composition/inventory-directories.module.js';
import { OrderDirectoryModule } from '#src/composition/order-directory.module.js';
import { validate } from '#src/config/env.validation.js';
import { ClockModule } from '#src/infrastructure/clock/clock.module.js';
import { createClsModule } from '#src/infrastructure/database/cls.config.js';
import { PrismaModule } from '#src/infrastructure/database/prisma.module.js';
import { RateLimitModule } from '#src/infrastructure/rate-limit/rate-limit.module.js';
import { OutboxWorkerModule } from '#src/infrastructure/outbox/outbox-worker.module.js';
import { CheckoutWorkerModule } from '#src/modules/checkout/checkout-worker.module.js';

/** Gốc của tiến trình worker (`src/worker.ts`): outbox dispatcher và consumer BullMQ của các module, không HTTP (ADR 0003). */
@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true, validate }),
    // Không có request HTTP: giao dịch tự mở ngữ cảnh CLS khi chạy.
    createClsModule({ mountMiddleware: false }),
    PrismaModule,
    ClockModule,
    OutboxWorkerModule,
    // Port `VariantDirectory`/`ActorDirectory` mà `InventoryModule` (T10 xoá Hàng chờ xuất) cần, như ở `AppModule`.
    InventoryDirectoriesModule,
    // Port `OrderDirectory` của `ReturnsRefundsModule` (guard T13).
    OrderDirectoryModule,
    ConsentEvidenceModule,
    RateLimitModule,
    CheckoutWorkerModule,
  ],
})
export class WorkerModule {}
