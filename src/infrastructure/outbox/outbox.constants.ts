/** Ngưỡng của outbox (spec Ticket 125 Q3, Q4, Q14; 04-data-flows §10, §12; business/06 mục 5). */
export const OUTBOX_MAX_ATTEMPTS = 10;
export const OUTBOX_RETRY_BASE_MS = 60_000;
export const OUTBOX_RETRY_CAP_MS = 6 * 60 * 60_000;
/** Dòng `ENQUEUED` quá hạn này mà chưa xong là dòng kẹt, được enqueue lại (ADR 0007). */
export const OUTBOX_STUCK_AFTER_MS = 15 * 60_000;
export const OUTBOX_RECONCILE_EVERY_MS = 5 * 60_000;
export const OUTBOX_PURGE_EVERY_MS = 24 * 60 * 60_000;
export const OUTBOX_RETENTION_DAYS = 90;
export const OUTBOX_DISPATCH_INTERVAL_MS = 1_000;
export const OUTBOX_BATCH_SIZE = 100;
export const OUTBOX_PURGE_BATCH_SIZE = 1_000;
export const OUTBOX_QUEUE_NAME = 'outbox';
/** Tên job trong hàng đợi outbox. */
export const OUTBOX_JOBS = { process: 'process', reconcile: 'reconcile', purge: 'purge' } as const;
