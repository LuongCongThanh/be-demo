import { ConflictError } from '#src/common/errors/business-errors.js';
import type { AccountStatus } from '#src/modules/user-profile/models/staff-account.model.js';
import type { CustomerSearchTerm } from '#src/modules/user-profile/models/customer-account.model.js';

export const CUSTOMER_NOT_FOUND = 'Customer not found';

const PHONE_LIKE = /^[\d+\s-]+$/;
const PHONE_SEPARATORS = /[\s-]/g;

/**
 * Phân loại `q` của `GET /admin/customers` (Q1): chỉ gồm số, `+`, khoảng trắng và `-` là tìm theo số điện thoại
 * (bỏ khoảng trắng và `-` trước khi so khớp); còn lại là tìm theo email. Rỗng thì không lọc.
 */
export function classifySearch(q: string | undefined): CustomerSearchTerm | null {
  const text = q?.trim();
  if (!text) return null;
  if (PHONE_LIKE.test(text)) {
    const value = text.replace(PHONE_SEPARATORS, '');
    return value ? { kind: 'phone', value } : null;
  }
  return { kind: 'email', value: text };
}

/** Khác Quản lý shop (idempotent), Khách hàng sai trạng thái nguồn là `409` (Q6). */
export function assertCanDisable(status: AccountStatus): void {
  if (status === 'DISABLED') throw new ConflictError('Customer account is already disabled');
}

export function assertCanEnable(status: AccountStatus): void {
  if (status !== 'DISABLED') throw new ConflictError('Customer account is not disabled');
}
