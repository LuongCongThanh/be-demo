import { Inject, Injectable } from '@nestjs/common';
import { TransactionHost } from '@nestjs-cls/transactional';
import type { PrismaTransactionHost } from '#src/infrastructure/database/cls-transaction-runner.js';
import type { OutboxPayload } from '#src/infrastructure/outbox/outbox.port.js';
import { OutboxStore, type OutboxRetry, type OutboxRow, type OutboxStats } from '#src/infrastructure/outbox/outbox-store.port.js';

const UNFINISHED = ['PENDING', 'ENQUEUED'] as const;

function ageSeconds(oldest: Date | null, now: Date): number {
  return oldest ? Math.max(0, (now.getTime() - oldest.getTime()) / 1000) : 0;
}

/** Adapter Prisma của `OutboxStore` (11-database §4.10); khoá dòng bằng `FOR UPDATE SKIP LOCKED` để nhiều worker chạy cùng lúc. */
@Injectable()
export class PrismaOutboxStore extends OutboxStore {
  constructor(@Inject(TransactionHost) private readonly txHost: PrismaTransactionHost) {
    super();
  }

  claimDue(now: Date, limit: number): Promise<string[]> {
    return this.claim('PENDING', now, limit);
  }

  claimStuck(now: Date, limit: number): Promise<string[]> {
    return this.claim('ENQUEUED', now, limit);
  }

  private async claim(status: (typeof UNFINISHED)[number], now: Date, limit: number): Promise<string[]> {
    if (!this.txHost.isTransactionActive()) {
      throw new Error('OutboxStore.claim requires an active transaction: call it inside TransactionRunner.run()');
    }
    const rows = await this.txHost.tx.$queryRaw<{ id: string }[]>`
      SELECT id FROM outbox_events
      WHERE status = ${status}::"OutboxEventStatus" AND next_attempt_at <= ${now}
      ORDER BY next_attempt_at
      LIMIT ${limit}
      FOR UPDATE SKIP LOCKED`;
    return rows.map((row) => row.id);
  }

  async markEnqueued(ids: string[], checkBy: Date): Promise<void> {
    if (ids.length === 0) return;
    await this.txHost.tx.outboxEvent.updateMany({
      where: { id: { in: ids }, status: { in: [...UNFINISHED] } },
      data: { status: 'ENQUEUED', nextAttemptAt: checkBy },
    });
  }

  async release(ids: string[], at: Date): Promise<void> {
    if (ids.length === 0) return;
    await this.txHost.tx.outboxEvent.updateMany({
      where: { id: { in: ids }, status: 'ENQUEUED' },
      data: { status: 'PENDING', nextAttemptAt: at },
    });
  }

  async find(id: string): Promise<OutboxRow | null> {
    const row = await this.txHost.tx.outboxEvent.findUnique({
      where: { id },
      select: { id: true, type: true, aggregateType: true, aggregateId: true, payload: true, status: true, attempts: true },
    });
    return row ? { ...row, payload: row.payload as OutboxPayload } : null;
  }

  async markDone(id: string, processedAt: Date): Promise<boolean> {
    const { count } = await this.txHost.tx.outboxEvent.updateMany({
      where: { id, status: { in: [...UNFINISHED] } },
      data: { status: 'DONE', processedAt, nextAttemptAt: null },
    });
    return count === 1;
  }

  async recordFailure(id: string, previousAttempts: number, retry: OutboxRetry): Promise<boolean> {
    const { count } = await this.txHost.tx.outboxEvent.updateMany({
      where: { id, attempts: previousAttempts, status: { in: [...UNFINISHED] } },
      data: {
        attempts: previousAttempts + 1,
        status: retry.status,
        nextAttemptAt: retry.status === 'PENDING' ? retry.nextAttemptAt : null,
      },
    });
    return count === 1;
  }

  purgeDone(before: Date, limit: number): Promise<number> {
    return this.txHost.tx.$executeRaw`
      DELETE FROM outbox_events WHERE id IN (
        SELECT id FROM outbox_events WHERE status = 'DONE' AND processed_at < ${before} LIMIT ${limit})`;
  }

  async stats(now: Date): Promise<OutboxStats> {
    const [row] = await this.txHost.tx.$queryRaw<{ failed: number; oldest_pending: Date | null; earliest_check: Date | null }[]>`
      SELECT count(*) FILTER (WHERE status = 'FAILED')::int AS failed,
             min(created_at) FILTER (WHERE status = 'PENDING') AS oldest_pending,
             min(next_attempt_at) FILTER (WHERE status = 'ENQUEUED') AS earliest_check
      FROM outbox_events WHERE status IN ('PENDING', 'ENQUEUED', 'FAILED')`;
    return {
      failed: row.failed,
      oldestPendingSeconds: ageSeconds(row.oldest_pending, now),
      // Hạn kiểm còn ở tương lai thì 0: dòng chưa kẹt.
      enqueuedOverdueSeconds: ageSeconds(row.earliest_check, now),
    };
  }
}
