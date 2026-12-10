import type { InvitationView } from '#src/modules/auth/services/auth.service.js';

// PENDING: Chờ kích hoạt (ADR 0022); Ticket 97 tạo Quản lý shop ở trạng thái này qua Lời mời.
export const AccountStatus = { PENDING: 'PENDING', ACTIVE: 'ACTIVE', DISABLED: 'DISABLED' } as const;
export type AccountStatus = (typeof AccountStatus)[keyof typeof AccountStatus];

/** Tài khoản Quản lý shop như back-office hiển thị. Vai trò luôn là `STAFF` (ADR 0022). */
export interface StaffAccount {
  id: string;
  email: string;
  /** `null` khi người được mời chưa điền họ tên; back-office hiện email thay thế (business/07 §3.3). */
  fullName: string | null;
  status: AccountStatus;
  createdAt: Date;
  updatedAt: Date;
}

/** Lời mời gần nhất (business/07 §2.3); `auth` suy ra từ link Lời mời mới nhất và sở hữu kiểu này. */
export type StaffInvitation = InvitationView;

/** Quản lý shop kèm Lời mời gần nhất; `null` khi chưa từng được mời (Staff tạo trước Ticket 97). */
export interface StaffAccountView extends StaffAccount {
  invitation: StaffInvitation | null;
}

/** Thay đổi Admin gửi qua `PATCH /admin/staff/:id`; trường vắng mặt thì giữ nguyên. */
export interface StaffChanges {
  fullName?: string;
  email?: string;
}
