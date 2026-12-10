export const AccountType = { CUSTOMER: 'CUSTOMER', STAFF: 'STAFF', ADMIN: 'ADMIN' } as const;
export type AccountType = (typeof AccountType)[keyof typeof AccountType];

/** `PENDING`: Chờ kích hoạt, chưa có mật khẩu. Chỉ `ACTIVE` được đăng nhập, refresh và dùng access token. */
export type AccountStatus = 'PENDING' | 'ACTIVE' | 'DISABLED';

/** Cách đăng nhập của một Tài khoản (`GET /me`). `hasPassword` là `password_hash != null`, kể cả hash cũ Ticket 104 giữ. */
export interface SignInMethods {
  hasPassword: boolean;
  googleLinked: boolean;
}

/** Tài khoản đăng nhập (bảng `users`). */
export interface Account {
  id: string;
  email: string;
  /** `null` khi Chờ kích hoạt (ADR 0022). */
  passwordHash: string | null;
  /** `null` khi Quản lý shop được mời chưa điền họ tên (Ticket 97). */
  fullName: string | null;
  phone: string | null;
  role: AccountType;
  status: AccountStatus;
  sessionVersion: number;
  emailVerifiedAt: Date | null;
  interfaceLocale: string;
  emailLocale: string;
  googleSubject: string | null;
}

/**
 * Khách hàng mới từ đăng nhập Google (US-502 AC2): Hoạt động, email đã xác thực, liên kết subject. Không có mật
 * khẩu hay số điện thoại (không tạo mật khẩu ngẫu nhiên hay số giả).
 */
export interface NewGoogleCustomer {
  email: string;
  fullName: string;
  googleSubject: string;
  emailVerifiedAt: Date;
  /** Ngôn ngữ storefront lúc tạo, dùng cho cả giao diện và thư (BR-AUTH-10). */
  locale: 'vi' | 'en';
}

/** Liên kết Google vào Tài khoản đã có; `activate` chuyển Khách hàng Chờ kích hoạt sang Hoạt động (US-502 AC3). */
export interface GoogleLink {
  googleSubject: string;
  activate: boolean;
  emailVerifiedAt: Date;
}

/** Khách hàng mới tự đăng ký: Chờ kích hoạt, chưa có mật khẩu và số điện thoại (ADR 0022). */
export interface NewPendingCustomer {
  email: string;
  fullName: string;
  /** Ngôn ngữ storefront lúc đăng ký, dùng cho cả giao diện và thư (BR-AUTH-10). */
  locale: 'vi' | 'en';
}

/** Ngôn ngữ thư: Khách hàng theo ngôn ngữ đã chọn, Tài khoản nội bộ luôn tiếng Việt (business/07 §5). */
export function mailLocaleOf(account: Pick<Account, 'role' | 'emailLocale'>): 'vi' | 'en' {
  return account.role === 'CUSTOMER' && account.emailLocale === 'en' ? 'en' : 'vi';
}

export interface SessionState {
  sessionVersion: number;
  role: AccountType;
  status: AccountStatus;
}

/** Đổi mật khẩu bằng link: kích hoạt (`PENDING` → `ACTIVE`) hoặc đặt lại (tăng `session_version`). */
export interface PasswordFromLink {
  passwordHash: string;
  activate: boolean;
  bumpSessionVersion: boolean;
  emailVerifiedAt: Date;
}
