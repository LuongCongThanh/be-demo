export const AccountType = { CUSTOMER: 'CUSTOMER', STAFF: 'STAFF', ADMIN: 'ADMIN' } as const;
export type AccountType = (typeof AccountType)[keyof typeof AccountType];

export type AccountStatus = 'ACTIVE' | 'DISABLED';

/** Tài khoản đăng nhập (bảng `users`). */
export interface Account {
  id: string;
  email: string;
  passwordHash: string;
  fullName: string;
  phone: string;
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
}

/** Tài khoản Quản lý shop mới: ACTIVE, đã xác thực email, gán Vai trò hệ thống `Staff`. */
export interface NewStaffAccount {
  email: string;
  passwordHash: string;
  fullName: string;
}
