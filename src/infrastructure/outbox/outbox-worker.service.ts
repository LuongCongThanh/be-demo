import { Injectable } from '@nestjs/common';
import { OUTBOX_JOBS, OUTBOX_PURGE_EVERY_MS, OUTBOX_RECONCILE_EVERY_MS } from '#src/infrastructure/outbox/outbox.constants.js';
import { OutboxDispatcherService } from '#src/infrastructure/outbox/outbox-dispatcher.service.js';
import { OutboxMaintenanceService } from '#src/infrastructure/outbox/outbox-maintenance.service.js';
import { OutboxProcessorService } from '#src/infrastructure/outbox/outbox-processor.service.js';
import { JobQueue } from '#src/infrastructure/queue/job-queue.port.js';

/** Bật outbox trong tiến trình worker (04-data-flows §10, §12); `src/worker.ts` gọi `start()` sau khi dựng context. */
@Injectable()
export class OutboxWorker {
  constructor(
    private readonly dispatcher: OutboxDispatcherService,
    private readonly processor: OutboxProcessorService,
    private readonly maintenance: OutboxMaintenanceService,
    private readonly queue: JobQueue,
  ) {}

  /** Xử lý job và lịch định kỳ, rồi vòng dispatcher mỗi giây. */
  async start(): Promise<void> {
    await this.startJobs();
    this.dispatcher.startPolling();
  }

  /** Xử lý job, lịch quét dòng kẹt (5 phút) và dọn dòng `DONE` cũ (hằng ngày), chưa chạy vòng dispatcher. */
  async startJobs(): Promise<void> {
    this.queue.process({
      [OUTBOX_JOBS.process]: (data) => this.processor.process(data['eventId']!),
      [OUTBOX_JOBS.reconcile]: () => this.dispatcher.reconcileStuck(),
      [OUTBOX_JOBS.purge]: () => this.maintenance.purgeDone(),
    });
    await this.queue.schedule(OUTBOX_JOBS.reconcile, OUTBOX_RECONCILE_EVERY_MS);
    await this.queue.schedule(OUTBOX_JOBS.purge, OUTBOX_PURGE_EVERY_MS);
  }
}
