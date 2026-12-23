/** Giá trị trong payload: chỉ ID và mã (order_id, payment_id, Mã đơn), không PII (04-data-flows §10). */
export type OutboxPayloadValue = string | number | boolean | null;

export type OutboxPayload = Readonly<Record<string, OutboxPayloadValue>>;

export interface OutboxEventInput {
  /** `<module>.<sự-kiện>`, ví dụ `ordering.order-placed` (danh mục ở 04-data-flows §10). */
  type: string;
  aggregateType: string;
  aggregateId: string;
  payload: OutboxPayload;
}

/**
 * Port ghi sự kiện vào outbox. Adapter ghi bằng client của giao dịch đang mở, nên dòng outbox commit
 * hoặc rollback cùng thay đổi domain (ADR 0003). Gọi khi chưa mở giao dịch thì ném lỗi.
 */
export abstract class Outbox {
  /** Trả `event_id` (id của dòng outbox). */
  abstract publish(event: OutboxEventInput): Promise<string>;
}
