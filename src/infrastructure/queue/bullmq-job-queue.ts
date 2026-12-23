import { Injectable, Logger, OnApplicationShutdown } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Queue, Worker, type Job } from 'bullmq';
import { JobQueue, JobQueueOptions, type JobData, type JobHandlers } from '#src/infrastructure/queue/job-queue.port.js';

/** Job chạy một lần: retry do dòng nguồn trong PostgreSQL quyết định, không do BullMQ (spec Ticket 125 Q2). */
const JOB_OPTIONS = { attempts: 1, removeOnComplete: true, removeOnFail: true };

/**
 * `JobQueue` trên BullMQ, kết nối bằng `REDIS_URL`. Hàng đợi phía ghi không xếp lệnh khi mất kết nối
 * (`add` lỗi ngay, ADR 0008); Worker tự chờ Redis trở lại. Đóng Worker rồi Queue khi tắt tiến trình.
 */
@Injectable()
export class BullmqJobQueue extends JobQueue implements OnApplicationShutdown {
  private readonly log = new Logger(BullmqJobQueue.name);
  private readonly url: string;
  private readonly queue: Queue;
  private worker?: Worker;

  constructor(
    config: ConfigService,
    private readonly options: JobQueueOptions,
  ) {
    super();
    this.url = config.getOrThrow<string>('REDIS_URL');
    this.queue = new Queue(options.name, { connection: { url: this.url, enableOfflineQueue: false }, prefix: options.prefix });
    this.queue.on('error', (error: Error) => this.log.warn(`Queue ${options.name}: ${error.message}`));
  }

  async add(name: string, jobId: string, data: JobData): Promise<void> {
    await this.queue.add(name, data, { ...JOB_OPTIONS, jobId });
  }

  async schedule(name: string, everyMs: number): Promise<void> {
    await this.queue.upsertJobScheduler(name, { every: everyMs }, { name, data: {}, opts: JOB_OPTIONS });
  }

  process(handlers: JobHandlers): void {
    if (this.worker) throw new Error(`Queue ${this.options.name} is already being processed`);
    this.worker = new Worker(
      this.options.name,
      async (job: Job<JobData>) => {
        const handler = handlers[job.name];
        if (!handler) throw new Error(`No handler for job ${job.name}`);
        await handler(job.data);
      },
      { connection: { url: this.url }, prefix: this.options.prefix },
    );
    this.worker.on('error', (error: Error) => this.log.warn(`Worker ${this.options.name}: ${error.message}`));
    this.worker.on('failed', (job, error: Error) => this.log.error(`Job ${job?.name} ${job?.id} failed: ${error.message}`));
  }

  async onApplicationShutdown(): Promise<void> {
    await this.worker?.close();
    await this.queue.close();
  }
}
