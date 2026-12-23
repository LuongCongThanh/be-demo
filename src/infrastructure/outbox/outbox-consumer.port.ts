import type { OutboxPayload } from '#src/infrastructure/outbox/outbox.port.js';

/** Một sự kiện như consumer nhận: chỉ ID và mã; consumer đọc dữ liệu cần thiết từ DB lúc chạy. */
export interface OutboxEvent {
  id: string;
  type: string;
  aggregateType: string;
  aggregateId: string;
  payload: OutboxPayload;
}

/**
 * Một tác dụng phụ của một loại sự kiện (04-data-flows §10). Giao at-least-once: `handle` có thể chạy lại
 * cho cùng sự kiện, nên phải idempotent theo `dedupKey` (`event_id` + `sideEffect`, không đổi giữa các lần).
 * Trả về bình thường = xác nhận thành công; ném lỗi = thử lại sau (ADR 0007).
 */
export interface OutboxConsumer {
  readonly type: string;
  readonly sideEffect: string;
  handle(event: OutboxEvent, dedupKey: string): Promise<void>;
}

/** Nơi module nghiệp vụ đăng ký consumer trong tiến trình worker, thường ở `onModuleInit`. */
export abstract class OutboxConsumers {
  /** Ném lỗi khi đã có consumer cùng `type` và `sideEffect`. */
  abstract register(consumer: OutboxConsumer): void;
  abstract forType(type: string): readonly OutboxConsumer[];
}
