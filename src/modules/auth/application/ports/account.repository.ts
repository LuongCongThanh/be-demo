import type { Account, AccountStatus, LoginState, NewAccount, NewStaffAccount, SessionState } from '#src/modules/auth/domain/account.model.js';

/** Mọi đọc/ghi phần đăng nhập của `users`: email, mật khẩu, Google, trạng thái, `session_version`, loại Tài khoản. */
export abstract class AccountRepository {
  abstract findByEmail(email: string): Promise<Account | null>;
  abstract findByGoogleSubjectOrEmail(googleSubject: string, email: string): Promise<Account | null>;
  /** Ném lỗi "không tìm thấy" của Prisma (bộ lọc đổi thành 404) khi Tài khoản không tồn tại. */
  abstract getById(id: string): Promise<Account>;
  abstract findSessionState(id: string): Promise<SessionState | null>;
  /** Ném `ConflictError(EMAIL_IN_USE_MESSAGE)` khi đụng unique `email`. Tài khoản luôn là CUSTOMER, ACTIVE. */
  abstract createCustomer(account: NewAccount): Promise<Account>;
  /** Trả id. Ném `ConflictError(EMAIL_IN_USE_MESSAGE)` khi đụng unique `email` (race). */
  abstract createStaff(account: NewStaffAccount): Promise<string>;
  /** Khi vô hiệu hoá: tăng `session_version` (access token cũ → 401). Refresh token thu hồi riêng. */
  abstract updateStatus(id: string, status: AccountStatus): Promise<void>;
  abstract updateLoginState(id: string, state: LoginState): Promise<void>;
  /** Đặt lại bộ đếm đăng nhập sai và mở khoá. */
  abstract clearLoginLock(id: string): Promise<void>;
  abstract linkGoogleSubject(id: string, googleSubject: string): Promise<Account>;
  abstract markEmailVerified(id: string): Promise<void>;
  abstract setPasswordHash(id: string, passwordHash: string): Promise<void>;
}
