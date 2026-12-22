/** Một lượt người dùng back-office xem dữ liệu cá nhân Người mua (CMP-07, US-1102). */
export type DataAccessEntry =
  /** Mở chi tiết Khách hàng: trỏ tới Tài khoản. */
  | { action: 'VIEW_CUSTOMER'; staffUserId: string; subjectUserId: string }
  /** Mở chi tiết Đơn hàng: trỏ tới đơn và Tài khoản đã đặt (`null` với đơn lịch sử chưa gắn). */
  | { action: 'VIEW_ORDER'; staffUserId: string; orderId: string; subjectUserId: string | null }
  /** Tìm Khách hàng hoặc đơn theo số điện thoại: adapter chỉ lưu HMAC của `phone`, không lưu số thô. */
  | { action: 'SEARCH_BY_PHONE'; staffUserId: string; phone: string };

/**
 * Port ghi lịch sử truy cập dữ liệu cá nhân (`data_access_logs`, Ticket 116), dùng chung như `AuditLog`. Route đọc
 * PII `await` lệnh ghi trước khi trả (Q3): ghi lỗi thì request lỗi, không có lượt xem nào không được ghi.
 */
export abstract class DataAccessLog {
  abstract record(entry: DataAccessEntry): Promise<void>;
}
