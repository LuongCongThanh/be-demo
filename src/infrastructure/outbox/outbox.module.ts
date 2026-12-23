import { Module } from '@nestjs/common';
import { Outbox } from '#src/infrastructure/outbox/outbox.port.js';
import { OutboxService } from '#src/infrastructure/outbox/outbox.service.js';
import { OutboxStore } from '#src/infrastructure/outbox/outbox-store.port.js';
import { PrismaOutboxStore } from '#src/infrastructure/outbox/prisma-outbox.store.js';

/**
 * Phần outbox chỉ cần PostgreSQL: `Outbox` để module nghiệp vụ phát sự kiện trong giao dịch (ADR 0003),
 * và `OutboxStore` cho worker và số liệu. Không kết nối Redis, nên API import được.
 */
@Module({
  providers: [
    OutboxService,
    { provide: Outbox, useExisting: OutboxService },
    PrismaOutboxStore,
    { provide: OutboxStore, useExisting: PrismaOutboxStore },
  ],
  exports: [Outbox, OutboxStore],
})
export class OutboxModule {}
