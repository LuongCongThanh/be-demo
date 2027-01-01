import type { AccountType } from '#src/generated/prisma/enums.js';
import { Permission } from '#src/security/contracts/permission.enum.js';

/**
 * Quyền của hai Vai trò cố định (ADR 0022), là hằng số trong code và tính từ loại Tài khoản. Đổi ma trận
 * Quyền có hiệu lực ngay khi phát hành vì guard tính lại ở mỗi request, không đọc từ token hay DB.
 */

/**
 * Quản lý shop: theo ma trận docs/canonical/business/02-actors-permissions.md §3.2. Chỉ xem hàng hoá để vận
 * hành (Tồn kho, đơn hàng); mọi Quyền sửa hàng hoá, giá, Voucher và Tài khoản nội bộ là của Admin.
 * Quyền vận hành mới (đơn hàng, Tồn kho) thêm vào đây cùng enum.
 */
export const STAFF_PERMISSIONS: readonly Permission[] = [
  Permission.CATALOG_PRODUCT_VIEW,
  Permission.CATALOG_CATEGORY_VIEW,
  Permission.CATALOG_PRODUCT_OPTION_VIEW,
  Permission.OPERATIONS_INVENTORY_VIEW,
  Permission.OPERATIONS_INVENTORY_MANAGE,
  Permission.OPERATIONS_ORDER_VIEW,
  Permission.OPERATIONS_ORDER_MANAGE,
  Permission.OPERATIONS_RETURN_VIEW,
  Permission.OPERATIONS_RETURN_MANAGE,
  Permission.OPERATIONS_REFUND_VIEW,
  Permission.OPERATIONS_REFUND_MANAGE,
  Permission.ADMINISTRATION_CUSTOMER_ACCOUNT_VIEW,
  Permission.ADMINISTRATION_CUSTOMER_ACCOUNT_MANAGE,
];

/** Admin có toàn bộ enum, nên luôn có mọi Quyền của Quản lý shop. */
export const ADMIN_PERMISSIONS: readonly Permission[] = Object.values(Permission);

const PERMISSIONS_BY_ACCOUNT_TYPE: Readonly<Record<AccountType, readonly Permission[]>> = {
  ADMIN: ADMIN_PERMISSIONS,
  STAFF: STAFF_PERMISSIONS,
  CUSTOMER: [],
};

/** Quyền của một loại Tài khoản. Khách hàng và loại lạ không có Quyền nào (fail closed). */
export function permissionsOf(accountType: AccountType): readonly Permission[] {
  return Object.hasOwn(PERMISSIONS_BY_ACCOUNT_TYPE, accountType) ? PERMISSIONS_BY_ACCOUNT_TYPE[accountType] : [];
}
