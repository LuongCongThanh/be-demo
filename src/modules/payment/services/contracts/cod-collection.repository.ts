import type { CodCollection, CodCollectionStatus } from '#src/modules/payment/models/cod-collection.model.js';

/** Bảng `cod_collections`. Tự tham gia giao dịch đang mở. */
export abstract class CodCollectionRepository {
  /** Thêm khoản thu `PENDING`; đơn đã có khoản thu thì ném lỗi unique (mỗi đơn một dòng). */
  abstract createPending(orderId: string, amount: bigint): Promise<CodCollection>;
  /**
   * Đổi khoản thu của đơn từ `PENDING` sang `to` bằng một `UPDATE` có điều kiện; trả `true` khi đổi được dòng.
   * Hai lời gọi đồng thời: lời sau chờ khoá dòng, thấy trạng thái mới và đổi 0 dòng.
   */
  abstract changeFromPending(orderId: string, to: Exclude<CodCollectionStatus, 'PENDING'>, collectedAt: Date | null): Promise<boolean>;
  /** Khoá khoản thu của đơn (`FOR UPDATE`) tới hết giao dịch; `null` khi đơn không có. Chỉ dùng trong giao dịch. */
  abstract lockByOrder(orderId: string): Promise<CodCollection | null>;
  abstract findStatus(orderId: string): Promise<CodCollectionStatus | null>;
}
