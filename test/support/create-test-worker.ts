import { randomUUID } from 'node:crypto';
import { Test, TestingModule } from '@nestjs/testing';
import { Queue } from 'bullmq';
import { Clock } from '#src/infrastructure/clock/clock.port.js';
import { OUTBOX_QUEUE_NAME } from '#src/infrastructure/outbox/outbox.constants.js';
import { OutboxModule } from '#src/infrastructure/outbox/outbox.module.js';
import { JobQueueOptions } from '#src/infrastructure/queue/job-queue.port.js';
import { GhnClient } from '#src/modules/fulfillment/services/contracts/ghn-client.port.js';
import { WorkerModule } from '#src/worker.module.js';

export interface TestWorker {
  moduleRef: TestingModule;
  /** Hàng đợi BullMQ của riêng spec (prefix ngẫu nhiên) để đọc job; dọn sạch trong `close`. */
  queue: Queue;
  close(): Promise<void>;
}

/**
 * Dựng context của tiến trình worker (`WorkerModule`) cho spec, cùng `OutboxModule` để phát sự kiện.
 * Như `src/worker.ts` trước `OutboxWorker.start()`: chưa chạy gì; spec gọi dispatcher hoặc
 * `OutboxWorker.startJobs()` khi cần. Hàng đợi dùng prefix riêng trên Redis của `.env.test`, nên không
 * đụng hàng đợi của tiến trình hay spec khác. `ghn` thay adapter HTTP của GHN (spec không gọi GHN thật).
 */
export async function createTestWorker(options: { clock: Clock; ghn?: GhnClient }): Promise<TestWorker> {
  const prefix = `e2e-outbox-${randomUUID()}`;
  const builder = Test.createTestingModule({ imports: [WorkerModule, OutboxModule] })
    .overrideProvider(Clock)
    .useValue(options.clock)
    .overrideProvider(JobQueueOptions)
    .useValue({ name: OUTBOX_QUEUE_NAME, prefix });
  if (options.ghn) builder.overrideProvider(GhnClient).useValue(options.ghn);
  const moduleRef = await builder.compile();
  await moduleRef.init();
  const queue = new Queue(OUTBOX_QUEUE_NAME, { connection: { url: process.env['REDIS_URL'] }, prefix });
  return {
    moduleRef,
    queue,
    async close() {
      await moduleRef.close();
      await queue.obliterate({ force: true });
      await queue.close();
    },
  };
}
