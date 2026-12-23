import { Module } from '@nestjs/common';
import { OUTBOX_QUEUE_NAME } from '#src/infrastructure/outbox/outbox.constants.js';
import { OutboxConsumers } from '#src/infrastructure/outbox/outbox-consumer.port.js';
import { OutboxConsumerRegistry } from '#src/infrastructure/outbox/outbox-consumer-registry.service.js';
import { OutboxDispatcherService } from '#src/infrastructure/outbox/outbox-dispatcher.service.js';
import { OutboxMaintenanceService } from '#src/infrastructure/outbox/outbox-maintenance.service.js';
import { OutboxModule } from '#src/infrastructure/outbox/outbox.module.js';
import { OutboxProcessorService } from '#src/infrastructure/outbox/outbox-processor.service.js';
import { OutboxWorker } from '#src/infrastructure/outbox/outbox-worker.service.js';
import { QueueModule } from '#src/infrastructure/queue/queue.module.js';

/**
 * Phần outbox chỉ chạy trong tiến trình worker (`src/worker.ts`, ADR 0003): dispatcher, xử lý job, quét
 * dòng kẹt, dọn dòng cũ; `OutboxWorker.start()` bật tất cả. Module nghiệp vụ của worker import module này
 * để đăng ký consumer qua `OutboxConsumers`. API không import module này.
 */
@Module({
  imports: [OutboxModule, QueueModule.register({ name: OUTBOX_QUEUE_NAME, prefix: 'bull' })],
  providers: [
    OutboxWorker,
    OutboxDispatcherService,
    OutboxProcessorService,
    OutboxMaintenanceService,
    OutboxConsumerRegistry,
    { provide: OutboxConsumers, useExisting: OutboxConsumerRegistry },
  ],
  exports: [OutboxWorker, OutboxConsumers, OutboxDispatcherService, OutboxMaintenanceService],
})
export class OutboxWorkerModule {}
