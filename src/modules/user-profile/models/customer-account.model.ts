import type { AccountDisablementView, SignInMethods } from '#src/modules/auth/services/auth.service.js';
import type { AccountStatus } from '#src/modules/user-profile/models/staff-account.model.js';

/** Tài khoản Khách hàng như back-office hiển thị trong danh sách (Ticket 101). Không đơn, không địa chỉ. */
export interface CustomerAccount {
  id: string;
  email: string;
  fullName: string | null;
  /** `null` khi Tài khoản chưa nhập số điện thoại (Chờ kích hoạt, ADR 0022). */
  phone: string | null;
  status: AccountStatus;
  createdAt: Date;
}

/** Chi tiết: cách đăng nhập và Lần khoá gần nhất do `auth` sở hữu (đọc qua `AuthService`). */
export interface CustomerAccountDetail extends CustomerAccount, SignInMethods {
  lastDisablement: AccountDisablementView | null;
}

/** Điều kiện tìm đã phân loại: `phone` khi `q` toàn số (ghi lịch sử truy cập), ngược lại `email`. */
export type CustomerSearchTerm = { kind: 'phone'; value: string } | { kind: 'email'; value: string };

export interface CustomerListFilter {
  term: CustomerSearchTerm | null;
  status?: AccountStatus;
}
