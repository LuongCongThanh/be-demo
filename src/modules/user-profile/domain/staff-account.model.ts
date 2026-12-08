export const AccountStatus = { ACTIVE: 'ACTIVE', DISABLED: 'DISABLED' } as const;
export type AccountStatus = (typeof AccountStatus)[keyof typeof AccountStatus];

export interface StaffRole {
  id: string;
  name: string;
  isSystem: boolean;
}

/** Tài khoản Quản lý shop kèm Vai trò được gán (sắp theo tên), như back-office hiển thị. */
export interface StaffAccount {
  id: string;
  email: string;
  fullName: string;
  status: AccountStatus;
  roles: StaffRole[];
  createdAt: Date;
  updatedAt: Date;
}
