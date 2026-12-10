import type {
  Account,
  AccountStatus,
  GoogleLink,
  NewGoogleCustomer,
  NewPendingCustomer,
  PasswordFromLink,
  SessionState,
} from '#src/modules/auth/models/account.model.js';

/** Mọi đọc/ghi phần đăng nhập của `users`: email, mật khẩu, Google, trạng thái, `session_version`, loại Tài khoản. */
export abstract class AccountRepository {
  abstract findByEmail(email: string): Promise<Account | null>;
  /** Tài khoản đã liên kết subject; không có thì Tài khoản của email. */
  abstract findByGoogleSubjectOrEmail(googleSubject: string, email: string): Promise<Account | null>;
  /** Ném lỗi "không tìm thấy" của Prisma (bộ lọc đổi thành 404) khi Tài khoản không tồn tại. */
  abstract getById(id: string): Promise<Account>;
  /**
   * Với `lockForUpdate`, khoá dòng `users` trước khi đọc (chỉ gọi trong giao dịch). Mọi thao tác cấp phiên,
   * phát hành/dùng token qua email và đổi trạng thái khoá dòng này để chạy tuần tự theo Tài khoản.
   */
  abstract findById(id: string, options?: { lockForUpdate?: boolean }): Promise<Account | null>;
  abstract findSessionState(id: string): Promise<SessionState | null>;
  /**
   * Khách hàng Hoạt động từ Google. Ném `ConflictError(EMAIL_IN_USE_MESSAGE)` khi đụng unique `email` hoặc
   * `google_subject` (hai lần đăng nhập Google/đăng ký đồng thời).
   */
  abstract createGoogleCustomer(account: NewGoogleCustomer): Promise<Account>;
  /** Khách hàng Chờ kích hoạt. Ném `ConflictError(EMAIL_IN_USE_MESSAGE)` khi đụng unique `email` (đăng ký đồng thời). */
  abstract createPendingCustomer(account: NewPendingCustomer): Promise<Account>;
  /**
   * Quản lý shop được mời: Chờ kích hoạt, chưa có mật khẩu, họ tên và số điện thoại (Ticket 97). Trả id. Ném
   * `ConflictError(EMAIL_IN_USE_MESSAGE)` khi đụng unique `email` (race).
   */
  abstract createInvitedStaff(email: string): Promise<string>;
  /**
   * Admin đổi email Quản lý shop (US-1001 AC5): email mới chưa xác thực, xoá mật khẩu, đặt `status`, tăng
   * `session_version`. Ném `ConflictError(EMAIL_IN_USE_MESSAGE)` khi đụng unique `email` (race).
   */
  abstract changeEmail(id: string, email: string, status: AccountStatus): Promise<void>;
  /** Khi vô hiệu hoá: tăng `session_version` (access token cũ → 401). Refresh token thu hồi riêng. */
  abstract updateStatus(id: string, status: AccountStatus): Promise<void>;
  /** Trả Tài khoản sau khi ghi để cấp phiên trong cùng giao dịch. */
  abstract linkGoogle(id: string, link: GoogleLink): Promise<Account>;
  /** Trả Tài khoản sau khi ghi (có `session_version` mới) để cấp phiên trong cùng giao dịch. */
  abstract setPasswordFromLink(id: string, change: PasswordFromLink): Promise<Account>;
  /** Đổi mật khẩu khi đang đăng nhập (BR-AUTH-03): tăng `session_version`, trả Tài khoản sau khi ghi để cấp phiên. */
  abstract changePassword(id: string, passwordHash: string): Promise<Account>;
  /** Logout-all (BR-AUTH-06): access token cũ → 401. Refresh token thu hồi riêng. */
  abstract bumpSessionVersion(id: string): Promise<void>;
}
