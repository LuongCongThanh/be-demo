import { DynamicModule, Module } from '@nestjs/common';
import { BullmqJobQueue } from '#src/infrastructure/queue/bullmq-job-queue.js';
import { JobQueue, JobQueueOptions } from '#src/infrastructure/queue/job-queue.port.js';

/**
 * Hàng đợi BullMQ của tiến trình worker (Ticket 125); API không import module này. Module dùng hàng đợi
 * đặt tên qua `register`, nên `queue/` không phụ thuộc module nào dùng nó.
 */
@Module({})
export class QueueModule {
  static register(options: JobQueueOptions): DynamicModule {
    return {
      module: QueueModule,
      providers: [{ provide: JobQueueOptions, useValue: options }, BullmqJobQueue, { provide: JobQueue, useExisting: BullmqJobQueue }],
      exports: [JobQueue],
    };
  }
}
