import {
  OUTBOX_MAX_ATTEMPTS,
  OUTBOX_RETENTION_DAYS,
  OUTBOX_RETRY_BASE_MS,
  OUTBOX_RETRY_CAP_MS,
} from '#src/infrastructure/outbox/outbox.constants.js';
import type { OutboxEventInput } from '#src/infrastructure/outbox/outbox.port.js';
import type { OutboxRetry } from '#src/infrastructure/outbox/outbox-store.port.js';

const EVENT_TYPE = /^[a-z]+(?:-[a-z]+)*\.[a-z]+(?:-[a-z]+)*$/;
const DAY_MS = 24 * 60 * 60_000;

function isFlatValue(value: unknown): boolean {
  return value === null || ['string', 'number', 'boolean'].includes(typeof value);
}

/** Ném lỗi lập trình khi `type` không dạng `<module>.<sự-kiện>` hoặc payload không phẳng (spec Q11). */
export function assertOutboxEvent(event: OutboxEventInput): void {
  if (!EVENT_TYPE.test(event.type)) {
    throw new Error(`Outbox event type must look like "<module>.<event-name>": ${event.type}`);
  }
  const nested = Object.entries(event.payload).find(([, value]) => !isFlatValue(value));
  if (nested) {
    throw new Error(`Outbox payload must hold only ids and codes; "${nested[0]}" is not a flat value`);
  }
}

/** Thời gian chờ trước lần thử thứ `attempt + 1`: 1 phút × 2^(attempt − 1), trần 6 giờ (spec Q3). */
export function retryDelayMs(attempt: number): number {
  return Math.min(OUTBOX_RETRY_BASE_MS * 2 ** (attempt - 1), OUTBOX_RETRY_CAP_MS);
}

/** Sau lần thử lỗi thứ `attempts`: còn lượt thì về `PENDING` có backoff, hết lượt thì `FAILED` (ADR 0007). */
export function outcomeAfterFailure(attempts: number, now: Date): OutboxRetry {
  if (attempts >= OUTBOX_MAX_ATTEMPTS) return { status: 'FAILED' };
  return { status: 'PENDING', nextAttemptAt: new Date(now.getTime() + retryDelayMs(attempts)) };
}

/** Dòng `DONE` xử lý xong trước mốc này thì xoá (business/06 mục 5). */
export function purgeCutoff(now: Date): Date {
  return new Date(now.getTime() - OUTBOX_RETENTION_DAYS * DAY_MS);
}

/** Dedup key ổn định của một tác dụng phụ: `event_id` + loại tác dụng phụ (04-data-flows §10). */
export function outboxDedupKey(eventId: string, sideEffect: string): string {
  return `${eventId}-${sideEffect}`;
}
