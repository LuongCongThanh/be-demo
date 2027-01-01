import type { NewReturn, ReturnDecision, ReturnReason, ReturnRecord } from '#src/modules/returns-refunds/models/return.model.js';

/** Bảng `returns`, `return_items`. Tự tham gia giao dịch đang mở. */
export abstract class ReturnRepository {
  abstract create(input: NewReturn): Promise<ReturnRecord>;
  abstract findById(id: string): Promise<ReturnRecord | null>;
  /** Khoá dòng `returns` (`FOR UPDATE`) tới hết giao dịch rồi đọc. Chỉ dùng trong `TransactionRunner.run()`. */
  abstract lockById(id: string): Promise<ReturnRecord | null>;
  /** Mọi Đổi trả của đơn, mới nhất trước. */
  abstract findByOrder(orderId: string): Promise<ReturnRecord[]>;
  abstract updateReason(id: string, reason: ReturnReason): Promise<void>;
  abstract updateNotes(id: string, notes: string): Promise<void>;
  /** `RECORDED → RECEIVED` có điều kiện; `false` khi trạng thái đã khác. */
  abstract markReceived(id: string, receipt: { receivedById: string; receivedAt: Date }): Promise<boolean>;
  /** `RECEIVED → ACCEPTED | REJECTED` có điều kiện, kèm kết quả từng dòng; `false` khi trạng thái đã khác. */
  abstract decide(id: string, decision: ReturnDecision): Promise<boolean>;
  /** Còn Đổi trả đang mở: `RECORDED`/`RECEIVED`, hoặc `ACCEPTED` mà Hoàn tiền của nó còn `REQUESTED` (business/05 §4.4). */
  abstract hasOpen(orderId: string): Promise<boolean>;
}
