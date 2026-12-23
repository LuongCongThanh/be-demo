/** Dữ liệu của job: chỉ ID và mã, nguồn sự thật nằm ở PostgreSQL (ADR 0008). */
export type JobData = Readonly<Record<string, string>>;

export type JobHandlers = Readonly<Record<string, (data: JobData) => Promise<unknown>>>;

/** Tên hàng đợi và prefix key Redis, bind bằng `useValue`; test đặt prefix riêng để không đụng hàng đợi khác. */
export abstract class JobQueueOptions {
  abstract readonly name: string;
  abstract readonly prefix: string;
}

/**
 * Port hàng đợi job trên Redis (BullMQ). Chỉ tiến trình worker dùng; API không kết nối hàng đợi.
 * `add` lỗi ngay khi Redis không sẵn sàng để caller rollback và giữ dòng nguồn trong PostgreSQL.
 */
export abstract class JobQueue {
  /** Thêm job; `jobId` trùng một job còn trong hàng đợi thì bỏ qua (không chạy hai lần). */
  abstract add(name: string, jobId: string, data: JobData): Promise<void>;
  /** Job lặp lại mỗi `everyMs`; nhiều instance cùng đăng ký vẫn chỉ một lịch. */
  abstract schedule(name: string, everyMs: number): Promise<void>;
  /** Bắt đầu nhận job theo tên; job không có handler thì lỗi. */
  abstract process(handlers: JobHandlers): void;
}
