import type { OutboxEvent } from '#src/infrastructure/outbox/outbox-consumer.port.js';

export type OutboxStatus = 'PENDING' | 'ENQUEUED' | 'DONE' | 'FAILED';

export interface OutboxRow extends OutboxEvent {
  status: OutboxStatus;
  attempts: number;
}

export type OutboxRetry = { status: 'PENDING'; nextAttemptAt: Date } | { status: 'FAILED' };

export interface OutboxStats {
  failed: number;
  /** Tuổi (giây) của dòng `PENDING` cũ nhất; 0 khi không còn dòng. */
  oldestPendingSeconds: number;
  /** Số giây dòng `ENQUEUED` quá hạn kiểm lâu nhất (`now − next_attempt_at`); 0 khi không dòng nào quá hạn. */
  enqueuedOverdueSeconds: number;
}

/** Persistence của dispatcher, processor và job dọn (worker); `claim*` phải chạy trong giao dịch. */
export abstract class OutboxStore {
  /** Khoá và trả id dòng `PENDING` có `next_attempt_at <= now` (`SKIP LOCKED`). */
  abstract claimDue(now: Date, limit: number): Promise<string[]>;
  /** Khoá và trả id dòng `ENQUEUED` đã quá hạn kiểm `next_attempt_at <= now`. */
  abstract claimStuck(now: Date, limit: number): Promise<string[]>;
  abstract markEnqueued(ids: string[], checkBy: Date): Promise<void>;
  /** Đưa dòng `ENQUEUED` chưa vào được hàng đợi về `PENDING`, đến hạn lúc `at`. */
  abstract release(ids: string[], at: Date): Promise<void>;
  abstract find(id: string): Promise<OutboxRow | null>;
  /** Đổi có điều kiện: chỉ dòng chưa xong. Trả false khi dòng đã xong hoặc không còn. */
  abstract markDone(id: string, processedAt: Date): Promise<boolean>;
  /** Ghi lần thử lỗi nếu `attempts` vẫn là `previousAttempts` và dòng chưa xong. */
  abstract recordFailure(id: string, previousAttempts: number, retry: OutboxRetry): Promise<boolean>;
  /** Xoá tối đa `limit` dòng `DONE` có `processed_at < before`; trả số dòng đã xoá. */
  abstract purgeDone(before: Date, limit: number): Promise<number>;
  abstract stats(now: Date): Promise<OutboxStats>;
}
