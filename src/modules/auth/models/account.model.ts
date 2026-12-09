export const AccountType = { CUSTOMER: 'CUSTOMER', STAFF: 'STAFF', ADMIN: 'ADMIN' } as const;
export type AccountType = (typeof AccountType)[keyof typeof AccountType];

/** `PENDING`: Chờ kích hoạt, chưa có mật khẩu. Chỉ `ACTIVE` được đăng nhập, refresh và dùng access token. */
export type AccountStatus = 'PENDING' | 'ACTIVE' | 'DISABLED';

/** Tài khoản đăng nhập (bảng `users`). */
export interface Account {
  id: string;
  email: string;
  /** `null` khi Chờ kích hoạt (ADR 0022). */
  passwordHash: string | null;
  fullName: string;
  phone: string | null;
  role: AccountType;
  status: AccountStatus;
  sessionVersion: number;
  emailVerifiedAt: Date | null;
  interfaceLocale: string;
  emailLocale: string;
  googleSubject: string | null;
}

export interface NewAccount {
  email: string;
  passwordHash: string;
  fullName: string;
  phone: string;
  /** Tài khoản đã xác minh email ngay lúc tạo (đăng nhập Google). */
  emailVerifiedAt?: Date;
  googleSubject?: string;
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

/** Tài khoản Quản lý shop mới: ACTIVE, đã xác thực email, gán Vai trò hệ thống `Staff`. */
export interface NewStaffAccount {
  email: string;
  passwordHash: string;
  fullName: string;
}
