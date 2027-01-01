/**
 * Quyền (Permission): danh sách cố định, chỉ đổi khi phát hành phiên bản mới (GLOSSARY).
 * Nhóm logic theo tiền tố: CATALOG_*, PRICING_*, OPERATIONS_*, ADMINISTRATION_*. Quyền không lưu trong DB:
 * mỗi Vai trò cố định có hằng số Quyền ở `role-permissions.ts`, tính từ loại Tài khoản (ADR 0022).
 *
 * OPERATIONS_*: Vận hành: Tồn kho (Ticket 51), đơn hàng (Ticket 53), Đổi trả và Hoàn tiền (Ticket 34).
 * Thêm Quyền mới = thêm giá trị ở đây (Admin tự có) + thêm vào `STAFF_PERMISSIONS` nếu ma trận
 * business/02 §3.2 cho Quản lý shop.
 */
export enum Permission {
  // Catalog — admin/products
  CATALOG_PRODUCT_VIEW = 'CATALOG_PRODUCT_VIEW',
  CATALOG_PRODUCT_MANAGE = 'CATALOG_PRODUCT_MANAGE',
  // Catalog — admin/categories
  CATALOG_CATEGORY_VIEW = 'CATALOG_CATEGORY_VIEW',
  CATALOG_CATEGORY_MANAGE = 'CATALOG_CATEGORY_MANAGE',
  // Catalog — admin/sizes, admin/colors
  CATALOG_PRODUCT_OPTION_VIEW = 'CATALOG_PRODUCT_OPTION_VIEW',
  CATALOG_PRODUCT_OPTION_MANAGE = 'CATALOG_PRODUCT_OPTION_MANAGE',

  // Pricing — Giá khuyến mãi (admin/products/:id/sale-prices, admin/sale-prices)
  PRICING_SALE_PRICE_VIEW = 'PRICING_SALE_PRICE_VIEW',
  PRICING_SALE_PRICE_MANAGE = 'PRICING_SALE_PRICE_MANAGE',
  // Pricing — Voucher (admin/vouchers)
  PRICING_VOUCHER_VIEW = 'PRICING_VOUCHER_VIEW',
  PRICING_VOUCHER_MANAGE = 'PRICING_VOUCHER_MANAGE',

  // Operations — Tồn kho (admin/inventory): xem danh sách, sổ biến động; điều chỉnh, Kiểm kê
  OPERATIONS_INVENTORY_VIEW = 'OPERATIONS_INVENTORY_VIEW',
  OPERATIONS_INVENTORY_MANAGE = 'OPERATIONS_INVENTORY_MANAGE',
  // Operations — Đơn hàng (admin/orders): xem danh sách, chi tiết; xác nhận, đóng gói, huỷ (Ticket 53)
  OPERATIONS_ORDER_VIEW = 'OPERATIONS_ORDER_VIEW',
  OPERATIONS_ORDER_MANAGE = 'OPERATIONS_ORDER_MANAGE',
  // Operations — Đổi trả (admin/orders/:id/returns, admin/returns): ghi nhận, nhận hàng, quyết định (Ticket 34)
  OPERATIONS_RETURN_VIEW = 'OPERATIONS_RETURN_VIEW',
  OPERATIONS_RETURN_MANAGE = 'OPERATIONS_RETURN_MANAGE',
  // Operations — Hoàn tiền (admin/refunds): danh sách chờ xử lý, ghi nhận đã hoàn (Ticket 34)
  OPERATIONS_REFUND_VIEW = 'OPERATIONS_REFUND_VIEW',
  OPERATIONS_REFUND_MANAGE = 'OPERATIONS_REFUND_MANAGE',

  // Administration — Tài khoản nội bộ (admin/staff)
  ADMINISTRATION_INTERNAL_ACCOUNT_VIEW = 'ADMINISTRATION_INTERNAL_ACCOUNT_VIEW',
  ADMINISTRATION_INTERNAL_ACCOUNT_MANAGE = 'ADMINISTRATION_INTERNAL_ACCOUNT_MANAGE',
  // Administration — Tài khoản Khách hàng (admin/customers); cả Quản lý shop và Admin có
  ADMINISTRATION_CUSTOMER_ACCOUNT_VIEW = 'ADMINISTRATION_CUSTOMER_ACCOUNT_VIEW',
  ADMINISTRATION_CUSTOMER_ACCOUNT_MANAGE = 'ADMINISTRATION_CUSTOMER_ACCOUNT_MANAGE',
  // Administration — Cấu hình vận hành (admin/settings) và lịch sử sửa; chỉ Admin (Ticket 89)
  ADMINISTRATION_SETTINGS_VIEW = 'ADMINISTRATION_SETTINGS_VIEW',
  ADMINISTRATION_SETTINGS_MANAGE = 'ADMINISTRATION_SETTINGS_MANAGE',
  // Administration — ánh xạ phường/xã sang GHN (admin/ghn-ward-mappings); chỉ Admin (Ticket 129)
  ADMINISTRATION_GHN_WARD_MAPPING_VIEW = 'ADMINISTRATION_GHN_WARD_MAPPING_VIEW',
  ADMINISTRATION_GHN_WARD_MAPPING_MANAGE = 'ADMINISTRATION_GHN_WARD_MAPPING_MANAGE',
  // Administration — audit log back-office (admin/audit-logs); chỉ Admin (Ticket 89 Q2)
  ADMINISTRATION_AUDIT_LOG_VIEW = 'ADMINISTRATION_AUDIT_LOG_VIEW',
  // Administration — lịch sử truy cập dữ liệu cá nhân (admin/data-access-logs); chỉ Admin (Ticket 116 Q7)
  ADMINISTRATION_DATA_ACCESS_LOG_VIEW = 'ADMINISTRATION_DATA_ACCESS_LOG_VIEW',
}
