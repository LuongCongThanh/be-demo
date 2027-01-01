import { describe, expect, it } from 'vitest';
import { Permission } from '#src/security/contracts/permission.enum.js';
import { ADMIN_PERMISSIONS, STAFF_PERMISSIONS, permissionsOf } from '#src/security/contracts/role-permissions.js';

/**
 * Ma trận back-office ở docs/canonical/business/02-actors-permissions.md §3.2, ánh xạ sang enum `Permission`
 * đang có. Mỗi dòng "—" của Quản lý shop là một Quyền `STAFF` không có; dòng ✅ có Quyền tương ứng.
 */
const STAFF_DENIED_BY_MATRIX: ReadonlyArray<[row: string, permission: Permission]> = [
  ['Tạo, sửa, ẩn Sản phẩm và Biến thể', Permission.CATALOG_PRODUCT_MANAGE],
  ['Quản lý danh sách size và bảng màu', Permission.CATALOG_PRODUCT_OPTION_MANAGE],
  ['Đặt giá bán và Giá khuyến mãi', Permission.PRICING_SALE_PRICE_VIEW],
  ['Đặt giá bán và Giá khuyến mãi', Permission.PRICING_SALE_PRICE_MANAGE],
  ['Tạo, sửa, vô hiệu Voucher', Permission.PRICING_VOUCHER_VIEW],
  ['Tạo, sửa, vô hiệu Voucher', Permission.PRICING_VOUCHER_MANAGE],
  ['Mời, sửa, vô hiệu hoá Tài khoản Quản lý shop (chỉ Admin quản lý Tài khoản nội bộ)', Permission.ADMINISTRATION_INTERNAL_ACCOUNT_VIEW],
  ['Mời, sửa, vô hiệu hoá Tài khoản Quản lý shop (chỉ Admin quản lý Tài khoản nội bộ)', Permission.ADMINISTRATION_INTERNAL_ACCOUNT_MANAGE],
  // Danh mục là cấu hình hàng hoá: §1 "Admin quản lý toàn bộ: cấu hình, hàng hoá".
  ['Cấu hình hàng hoá: Danh mục', Permission.CATALOG_CATEGORY_MANAGE],
  ['Cấu hình vận hành: Phí ship dự phòng, Ngưỡng miễn phí ship, Hạn mức COD', Permission.ADMINISTRATION_SETTINGS_VIEW],
  ['Cấu hình vận hành: Phí ship dự phòng, Ngưỡng miễn phí ship, Hạn mức COD', Permission.ADMINISTRATION_SETTINGS_MANAGE],
  // Ticket 89 Q2: audit log back-office chỉ Admin đọc (§1 "Admin quản lý toàn bộ").
  ['Xem audit log back-office', Permission.ADMINISTRATION_AUDIT_LOG_VIEW],
  // Ticket 116 Q7 (CMP-07): lịch sử truy cập dữ liệu cá nhân chỉ Admin đọc.
  ['Xem lịch sử truy cập dữ liệu cá nhân', Permission.ADMINISTRATION_DATA_ACCESS_LOG_VIEW],
  ['Xem và sửa ánh xạ phường/xã sang GHN', Permission.ADMINISTRATION_GHN_WARD_MAPPING_VIEW],
  ['Xem và sửa ánh xạ phường/xã sang GHN', Permission.ADMINISTRATION_GHN_WARD_MAPPING_MANAGE],
];

/** Quản lý shop xem hàng hoá để vận hành (Tồn kho, đơn hàng), không sửa. */
const STAFF_GRANTED = [
  Permission.CATALOG_CATEGORY_VIEW,
  Permission.CATALOG_PRODUCT_OPTION_VIEW,
  Permission.CATALOG_PRODUCT_VIEW,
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

describe('role permissions', () => {
  it.each(STAFF_DENIED_BY_MATRIX)('STAFF lacks the permission of the "—" row "%s" (%s)', (_row, permission) => {
    expect(STAFF_PERMISSIONS).not.toContain(permission);
    expect(ADMIN_PERMISSIONS).toContain(permission);
  });

  it('TC-CUST-101 (AC01): STAFF and ADMIN hold both customer-account permissions, CUSTOMER holds neither', () => {
    for (const permission of [Permission.ADMINISTRATION_CUSTOMER_ACCOUNT_VIEW, Permission.ADMINISTRATION_CUSTOMER_ACCOUNT_MANAGE]) {
      expect(permissionsOf('STAFF')).toContain(permission);
      expect(permissionsOf('ADMIN')).toContain(permission);
      expect(permissionsOf('CUSTOMER')).not.toContain(permission);
    }
  });

  it.each([
    ['Nhập kho, điều chỉnh Tồn kho (có ghi lý do)', Permission.OPERATIONS_INVENTORY_MANAGE],
    ['Kiểm kê', Permission.OPERATIONS_INVENTORY_MANAGE],
    ['Nhập kho, điều chỉnh Tồn kho (có ghi lý do)', Permission.OPERATIONS_INVENTORY_VIEW],
    ['Kiểm kê', Permission.OPERATIONS_INVENTORY_VIEW],
  ])('US-701, US-702, US-703: STAFF and ADMIN hold the permission of the ✅ row "%s" (%s), CUSTOMER does not', (_row, permission) => {
    expect(permissionsOf('STAFF')).toContain(permission);
    expect(permissionsOf('ADMIN')).toContain(permission);
    expect(permissionsOf('CUSTOMER')).not.toContain(permission);
  });

  it.each([
    ['Xem danh sách và chi tiết đơn', Permission.OPERATIONS_ORDER_VIEW],
    ['Xác nhận đơn, chuyển Đang đóng gói, bàn giao vận chuyển', Permission.OPERATIONS_ORDER_MANAGE],
    ['Huỷ đơn ở Chờ xác nhận, Đã xác nhận, Đang đóng gói (T7, T9)', Permission.OPERATIONS_ORDER_MANAGE],
  ])(
    'US-601, US-602, US-604: STAFF and ADMIN hold the order permission of the ✅ row "%s" (%s), CUSTOMER does not [TC-SORD-009]',
    (_row, permission) => {
      expect(permissionsOf('STAFF')).toContain(permission);
      expect(permissionsOf('ADMIN')).toContain(permission);
      expect(permissionsOf('CUSTOMER')).not.toContain(permission);
    },
  );

  it.each([
    ['Ghi nhận Hoàn tiền thủ công', Permission.OPERATIONS_REFUND_VIEW],
    ['Ghi nhận Hoàn tiền thủ công', Permission.OPERATIONS_REFUND_MANAGE],
    ['Ghi nhận và xử lý Đổi trả (nhận hàng, Chấp nhận theo từng dòng, Từ chối)', Permission.OPERATIONS_RETURN_VIEW],
    ['Ghi nhận và xử lý Đổi trả (nhận hàng, Chấp nhận theo từng dòng, Từ chối)', Permission.OPERATIONS_RETURN_MANAGE],
  ])('US-605, US-606: STAFF and ADMIN hold the permission of the ✅ row "%s" (%s), CUSTOMER does not', (_row, permission) => {
    expect(permissionsOf('STAFF')).toContain(permission);
    expect(permissionsOf('ADMIN')).toContain(permission);
    expect(permissionsOf('CUSTOMER')).not.toContain(permission);
  });

  it('STAFF holds exactly the read permissions it needs to operate the shop', () => {
    expect([...STAFF_PERMISSIONS].sort()).toEqual([...STAFF_GRANTED].sort());
  });

  it('every permission is either granted to STAFF or denied by a matrix row', () => {
    const denied = new Set(STAFF_DENIED_BY_MATRIX.map(([, permission]) => permission));
    for (const permission of Object.values(Permission)) {
      expect(STAFF_PERMISSIONS.includes(permission) !== denied.has(permission)).toBe(true);
    }
  });

  it('ADMIN holds every permission of the enum, so it has every permission of STAFF', () => {
    expect([...ADMIN_PERMISSIONS].sort()).toEqual(Object.values(Permission).sort());
    for (const permission of STAFF_PERMISSIONS) expect(ADMIN_PERMISSIONS).toContain(permission);
  });

  it('permissionsOf derives the permissions from the account type; CUSTOMER has none', () => {
    expect(permissionsOf('ADMIN')).toBe(ADMIN_PERMISSIONS);
    expect(permissionsOf('STAFF')).toBe(STAFF_PERMISSIONS);
    expect(permissionsOf('CUSTOMER')).toEqual([]);
  });

  it('an unknown account type gets no permission (fail closed)', () => {
    expect(permissionsOf('UNKNOWN' as never)).toEqual([]);
  });
});
