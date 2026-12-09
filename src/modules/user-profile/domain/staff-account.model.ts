// PENDING: Chờ kích hoạt (ADR 0022); Ticket 97 tạo Quản lý shop ở trạng thái này qua Lời mời.
export const AccountStatus = { PENDING: 'PENDING', ACTIVE: 'ACTIVE', DISABLED: 'DISABLED' } as const;
export type AccountStatus = (typeof AccountStatus)[keyof typeof AccountStatus];

/** Tài khoản Quản lý shop như back-office hiển thị. Vai trò luôn là `STAFF` (ADR 0022). */
export interface StaffAccount {
  id: string;
  email: string;
  fullName: string;
  status: AccountStatus;
  createdAt: Date;
  updatedAt: Date;
}
