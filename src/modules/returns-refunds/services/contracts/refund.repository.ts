import type { Paginated } from '#src/common/pagination/paginate.js';
import type {
  NewRefund,
  Refund,
  RefundQuery,
  RefundReason,
  RefundRecording,
  RefundSource,
} from '#src/modules/returns-refunds/models/refund.model.js';

/** Bảng `refunds`. Tự tham gia giao dịch đang mở. */
export abstract class RefundRepository {
  /** Yêu cầu đã có của cùng thao tác `(nguồn tiền, reason, returnId)` (BR-REF-06). */
  abstract findOperation(source: RefundSource, reason: RefundReason, returnId: string | null): Promise<Refund | null>;
  /** Tổng `REQUESTED` và `REFUNDED` của nguồn tiền. */
  abstract sumOf(source: RefundSource): Promise<bigint>;
  abstract create(refund: NewRefund): Promise<Refund>;
  abstract findById(id: string): Promise<Refund | null>;
  /** Hoàn tiền của các Đổi trả, mỗi Đổi trả nhiều nhất một. */
  abstract findByReturns(returnIds: string[]): Promise<Refund[]>;
  abstract findPage(query: RefundQuery): Promise<Paginated<Refund>>;
  /** `REQUESTED → REFUNDED` có điều kiện; `false` khi đã ghi nhận. */
  abstract markRefunded(id: string, recording: RefundRecording & { recordedById: string }): Promise<boolean>;
}
