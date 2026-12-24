/** Một job chạy định kỳ trong tiến trình worker (ví dụ Đối soát GHN mỗi 15 phút). `run` ném lỗi = BullMQ ghi job lỗi. */
export interface RecurringJob {
  readonly name: string;
  readonly everyMs: number;
  run(): Promise<unknown>;
}

/**
 * Nơi module nghiệp vụ đăng ký job định kỳ trong tiến trình worker, thường ở `onModuleInit`. `OutboxWorker` lên lịch và
 * chạy chúng trên hàng đợi outbox, vì mỗi hàng đợi chỉ có một `process` (Ticket 128).
 */
export abstract class RecurringJobs {
  /** Ném lỗi khi đã có job cùng tên. */
  abstract register(job: RecurringJob): void;
  abstract list(): readonly RecurringJob[];
}
