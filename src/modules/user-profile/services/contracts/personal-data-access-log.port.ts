/**
 * Điểm ghi lịch sử truy cập dữ liệu cá nhân của Khách hàng (Ticket 101, Q3). Adapter hiện là no-op; Ticket 116
 * thay bằng adapter ghi thật (HMAC số điện thoại) mà không đổi nơi gọi.
 */
export abstract class PersonalDataAccessLog {
  /** Người dùng back-office tìm Khách hàng theo số điện thoại (`value` đã bỏ khoảng trắng và `-`). */
  abstract phoneSearched(entry: { actorUserId: string; phone: string }): Promise<void>;
  /** Người dùng back-office mở chi tiết một Khách hàng. */
  abstract detailViewed(entry: { actorUserId: string; customerId: string }): Promise<void>;
}
