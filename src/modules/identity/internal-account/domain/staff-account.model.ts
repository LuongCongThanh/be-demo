export const AccountStatus = { ACTIVE: 'ACTIVE', DISABLED: 'DISABLED' } as const;
export type AccountStatus = (typeof AccountStatus)[keyof typeof AccountStatus];

export interface StaffRole {
  id: string;
  name: string;
  isSystem: boolean;
}

/** Tài khoản Staff kèm Vai trò được gán (sắp theo tên). */
export interface StaffAccount {
  id: string;
  email: string;
  fullName: string;
  status: AccountStatus;
  roles: StaffRole[];
  createdAt: Date;
  updatedAt: Date;
}

export interface NewInternalAccount {
  email: string;
  passwordHash: string;
  fullName: string;
  role: 'STAFF' | 'ADMIN';
}

export interface InternalAccount {
  id: string;
  email: string;
  fullName: string;
  role: 'STAFF' | 'ADMIN';
}
