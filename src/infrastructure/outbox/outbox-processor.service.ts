import { Injectable, Logger } from '@nestjs/common';
import { Clock } from '#src/infrastructure/clock/clock.port.js';
import { OutboxConsumers } from '#src/infrastructure/outbox/outbox-consumer.port.js';
import { outboxDedupKey, outcomeAfterFailure } from '#src/infrastructure/outbox/outbox-event.util.js';
import { OutboxStore, type OutboxRow } from '#src/infrastructure/outbox/outbox-store.port.js';

/**
 * Xử lý một job `process` (ADR 0007): chạy mọi consumer của `type`; tất cả xác nhận thì `DONE`, một consumer
 * lỗi (hoặc chưa có consumer) thì ghi lần thử: còn lượt về `PENDING` có backoff, hết lượt `FAILED` kèm cảnh báo.
 * Lần sau chạy lại mọi consumer với cùng dedup key, consumer tự bỏ qua tác dụng phụ đã làm.
 */
@Injectable()
export class OutboxProcessorService {
  private readonly log = new Logger(OutboxProcessorService.name);

  constructor(
    private readonly store: OutboxStore,
    private readonly consumers: OutboxConsumers,
    private readonly clock: Clock,
  ) {}

  async process(eventId: string): Promise<void> {
    const row = await this.store.find(eventId);
    if (!row || row.status === 'DONE' || row.status === 'FAILED') return;
    try {
      await this.runConsumers(row);
    } catch (error) {
      await this.recordFailure(row, (error as Error).message);
      return;
    }
    await this.store.markDone(row.id, this.clock.now());
  }

  private async runConsumers(row: OutboxRow): Promise<void> {
    const consumers = this.consumers.forType(row.type);
    if (consumers.length === 0) throw new Error(`no consumer registered for ${row.type}`);
    const event = { id: row.id, type: row.type, aggregateType: row.aggregateType, aggregateId: row.aggregateId, payload: row.payload };
    for (const consumer of consumers) {
      await consumer.handle(event, outboxDedupKey(row.id, consumer.sideEffect));
    }
  }

  private async recordFailure(row: OutboxRow, reason: string): Promise<void> {
    const attempts = row.attempts + 1;
    const retry = outcomeAfterFailure(attempts, this.clock.now());
    // Không khớp dòng: lần chạy khác đã ghi lần thử này hoặc dòng đã xong, không cảnh báo hai lần.
    if (!(await this.store.recordFailure(row.id, row.attempts, retry))) return;
    const detail = `eventId=${row.id} type=${row.type} attempts=${attempts}: ${reason}`;
    if (retry.status === 'FAILED') {
      // Cảnh báo cần người xử lý (08-operations): dòng không bao giờ thành DONE nếu chưa có xác nhận.
      this.log.error(`outbox.event.failed ${detail}`);
    } else {
      this.log.warn(`outbox.event.retry ${detail}; next at ${retry.nextAttemptAt.toISOString()}`);
    }
  }
}
