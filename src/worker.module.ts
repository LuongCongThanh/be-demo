import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { validate } from '#src/config/env.validation.js';
import { ClockModule } from '#src/infrastructure/clock/clock.module.js';
import { createClsModule } from '#src/infrastructure/database/cls.config.js';
import { PrismaModule } from '#src/infrastructure/database/prisma.module.js';
import { OutboxWorkerModule } from '#src/infrastructure/outbox/outbox-worker.module.js';

/** Gốc của tiến trình worker (`src/worker.ts`): outbox dispatcher và consumer BullMQ, không HTTP (ADR 0003). */
@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true, validate }),
    // Không có request HTTP: giao dịch tự mở ngữ cảnh CLS khi chạy.
    createClsModule({ mountMiddleware: false }),
    PrismaModule,
    ClockModule,
    OutboxWorkerModule,
  ],
})
export class WorkerModule {}
