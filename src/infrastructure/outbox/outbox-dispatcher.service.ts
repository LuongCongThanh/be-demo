import { Injectable, Logger, OnApplicationShutdown } from '@nestjs/common';
import { Clock } from '#src/infrastructure/clock/clock.port.js';
import { TransactionRunner } from '#src/infrastructure/database/transaction-runner.port.js';
import { OUTBOX_BATCH_SIZE, OUTBOX_DISPATCH_INTERVAL_MS, OUTBOX_JOBS, OUTBOX_STUCK_AFTER_MS } from '#src/infrastructure/outbox/outbox.constants.js';
import { OutboxStore } from '#src/infrastructure/outbox/outbox-store.port.js';
import { JobQueue } from '#src/infrastructure/queue/job-queue.port.js';

/**
 * Đưa dòng outbox vào hàng đợi (ADR 0007): khoá lô dòng đến hạn, chuyển `ENQUEUED` với hạn kiểm 15 phút
 * và commit, rồi mới gọi Redis (không gọi Redis trong giao dịch). Dòng hàng đợi từ chối về lại `PENDING`;
 * tiến trình chết giữa chừng thì quét dòng kẹt enqueue lại sau hạn kiểm.
 */
@Injectable()
export class OutboxDispatcherService implements OnApplicationShutdown {
  private readonly log = new Logger(OutboxDispatcherService.name);
  private timer?: NodeJS.Timeout;
  private ticking = false;
  private failing = false;

  constructor(
    private readonly store: OutboxStore,
    private readonly queue: JobQueue,
    private readonly transactions: TransactionRunner,
    private readonly clock: Clock,
  ) {}

  /** Dòng `PENDING` có `next_attempt_at <= now`; trả số dòng đã vào hàng đợi. */
  dispatchDue(): Promise<number> {
    return this.enqueue((now) => this.store.claimDue(now, OUTBOX_BATCH_SIZE));
  }

  /** Dòng `ENQUEUED` quá hạn kiểm (kẹt, có thể Redis đã mất job); trả số dòng đã enqueue lại. */
  reconcileStuck(): Promise<number> {
    return this.enqueue((now) => this.store.claimStuck(now, OUTBOX_BATCH_SIZE));
  }

  /** Vòng lặp của worker; mỗi lượt đợi lượt trước xong. */
  startPolling(): void {
    this.timer ??= setInterval(() => void this.tick(), OUTBOX_DISPATCH_INTERVAL_MS);
  }

  onApplicationShutdown(): void {
    clearInterval(this.timer);
    this.timer = undefined;
  }

  private async tick(): Promise<void> {
    if (this.ticking) return;
    this.ticking = true;
    try {
      await this.dispatchDue();
      this.failing = false;
    } catch (error) {
      // Log một lần cho mỗi đợt lỗi liên tiếp, không lặp mỗi giây.
      if (!this.failing) this.log.warn(`Outbox dispatch failed: ${(error as Error).message}`);
      this.failing = true;
    } finally {
      this.ticking = false;
    }
  }

  private async enqueue(claim: (now: Date) => Promise<string[]>): Promise<number> {
    const now = this.clock.now();
    const ids = await this.transactions.run(async () => {
      const claimed = await claim(now);
      if (claimed.length === 0) return claimed;
      await this.store.markEnqueued(claimed, new Date(now.getTime() + OUTBOX_STUCK_AFTER_MS));
      return claimed;
    });
    const refused: string[] = [];
    let reason = '';
    for (const id of ids) {
      try {
        await this.queue.add(OUTBOX_JOBS.process, id, { eventId: id });
      } catch (error) {
        refused.push(id);
        reason ||= (error as Error).message;
      }
    }
    if (refused.length > 0) {
      await this.store.release(refused, now);
      this.log.warn(`Outbox queue refused ${refused.length} event(s); they stay PENDING: ${reason}`);
    }
    return ids.length - refused.length;
  }
}
