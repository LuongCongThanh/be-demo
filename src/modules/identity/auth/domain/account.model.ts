export const AccountType = { CUSTOMER: 'CUSTOMER', STAFF: 'STAFF', ADMIN: 'ADMIN' } as const;
export type AccountType = (typeof AccountType)[keyof typeof AccountType];

export type AccountStatus = 'ACTIVE' | 'DISABLED';

/** Tài khoản đăng nhập (bảng `users`), gồm cả trạng thái khoá đăng nhập. */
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
  failedLoginCount: number;
  failedLoginStartedAt: Date | null;
  lockedUntil: Date | null;
  lockCycles24h: number;
  lockCyclesStartedAt: Date | null;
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

/** Trạng thái đếm lần đăng nhập sai; chỉ ghi các trường được truyền. */
export interface LoginState {
  failedLoginCount: number;
  failedLoginStartedAt: Date | null;
  lockedUntil?: Date | null;
  lockCycles24h?: number;
  lockCyclesStartedAt?: Date | null;
}

export interface ProfileChanges {
  fullName?: string;
  phone?: string;
  interfaceLocale?: 'vi' | 'en';
  emailLocale?: 'vi' | 'en';
}

export interface SessionState {
  sessionVersion: number;
  role: AccountType;
}

export interface AddressFields {
  fullName: string;
  phone: string;
  provinceCode: string;
  provinceName: string;
  wardCode: string;
  wardName: string;
  addressLine: string;
  isDefault?: boolean;
}

export interface CustomerAddress extends AddressFields {
  id: string;
  userId: string;
  isDefault: boolean;
  createdAt: Date;
  updatedAt: Date;
}
