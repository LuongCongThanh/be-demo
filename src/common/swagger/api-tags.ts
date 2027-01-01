/**
 * Nguồn duy nhất cho tag Swagger: `@ApiTags(API_TAGS.X.name)` ở controller và
 * `addTag(name, description)` trong `openapi.ts` đều đọc từ đây, nên
 * không thể lệch chuỗi (lệch thì Swagger mất mô tả mà không báo lỗi).
 */
export const API_TAGS = {
  STOREFRONT_AUTH: {
    name: 'Storefront — Authentication',
    description: 'Customer registration, email verification, login, sessions and profile',
  },
  STOREFRONT_CATEGORIES: {
    name: 'Storefront — Categories',
    description: 'Public category tree, category detail and enabled content languages',
  },
  ADMIN_CATEGORIES: {
    name: 'Admin CMS — Categories',
    description: 'Back-office category, translation, language and image management — reads STAFF/ADMIN, writes ADMIN',
  },
  STOREFRONT_PRODUCTS: {
    name: 'Storefront — Products',
    description: 'Public product listing, details and variants',
  },
  STOREFRONT_CHECKOUT: {
    name: 'Storefront — Checkout',
    description: 'Short-lived checkout quotes and idempotent COD order placement for signed-in customers',
  },
  STOREFRONT_PROVINCES: {
    name: 'Storefront — Provinces & Wards',
    description: 'Public two-level administrative units (since 07/2025) used to pick a delivery address',
  },
  CALLBACK_GHN: {
    name: 'Callbacks — GHN',
    description: 'GHN order status callbacks, authenticated by a shared secret header; not for browsers',
  },
  STOREFRONT_ORDERS: {
    name: 'Storefront — Orders',
    description: "Signed-in customer's own order history, order detail as placed, and COD cancellation before packing",
  },
  ADMIN_PRODUCTS: {
    name: 'Admin CMS — Products',
    description: 'Product and variant management — writes gated to ADMIN',
  },
  STOREFRONT_PRODUCT_OPTIONS: {
    name: 'Storefront — Sizes & Colors',
    description: 'Public size list and color palette used by product variants',
  },
  ADMIN_PRODUCT_OPTIONS: {
    name: 'Admin CMS — Sizes & Colors',
    description: 'Manage shared size lists and color palettes — writes gated to ADMIN',
  },
  STOREFRONT_FABRICS: {
    name: 'Storefront — Fabrics',
    description: 'Visible bespoke fabrics, filtered by season, pattern and color',
  },
  ADMIN_FABRICS: {
    name: 'Admin CMS — Fabrics',
    description: 'Bespoke fabrics with one palette color and one image; hide only once used — reads STAFF/ADMIN, writes ADMIN',
  },
  ADMIN_STYLE_OPTIONS: {
    name: 'Admin CMS — Lapel & collar styles',
    description: 'Bespoke lapel styles (jackets, suits) and collar styles (shirts) with a model photo — reads STAFF/ADMIN, writes ADMIN',
  },
  ADMIN_SIZE_CHARTS: {
    name: 'Admin CMS — Size charts',
    description: 'Size chart per garment type and gender (MEN/WOMEN, no SUIT), one row per size in cm — reads STAFF/ADMIN, writes ADMIN',
  },
  ADMIN_SALE_PRICES: {
    name: 'Admin CMS — Sale prices',
    description:
      'Time-boxed sale prices per variant (no overlap per variant); upcoming editable, active only its end, ended read-only (needs PRICING_SALE_PRICE_*)',
  },
  ADMIN_VOUCHERS: {
    name: 'Admin CMS — Vouchers',
    description:
      'Order discount codes (percent with optional cap, or fixed amount); code immutable, locked fields after first use, delete only unused (needs PRICING_VOUCHER_*)',
  },
  ADMIN_STAFF: {
    name: 'Admin CMS — Staff Management',
    description:
      'Back-office staff accounts — create, rename, disable/enable (needs ADMINISTRATION_INTERNAL_ACCOUNT_* permissions, every change audited)',
  },
  ADMIN_CUSTOMERS: {
    name: 'Admin CMS — Customer Accounts',
    description:
      'Back-office customer accounts — list, search, view (needs ADMINISTRATION_CUSTOMER_ACCOUNT_VIEW), disable and enable (needs ADMINISTRATION_CUSTOMER_ACCOUNT_MANAGE)',
  },
  ADMIN_ORDERS: {
    name: 'Orders',
    description:
      'Back-office order list and detail, confirm, start packing and cancel COD orders one by one or in bulk (needs OPERATIONS_ORDER_VIEW to read, OPERATIONS_ORDER_MANAGE to change)',
  },
  ADMIN_RETURNS: {
    name: 'Returns',
    description:
      'Returns of delivered orders recorded by Staff: record, correct the reason, receive the goods, accept or reject per line (needs OPERATIONS_RETURN_VIEW to read, OPERATIONS_RETURN_MANAGE to change)',
  },
  ADMIN_REFUNDS: {
    name: 'Refunds',
    description:
      'Refunds owed and refunds made by hand at the gateway or by bank transfer (needs OPERATIONS_REFUND_VIEW to read, OPERATIONS_REFUND_MANAGE to record)',
  },
  ADMIN_GHN_WARD_MAPPINGS: {
    name: 'Admin CMS — GHN ward mappings',
    description:
      'Which GHN ward each ward is, wards still unmapped and the orders they block; every edit audited (needs ADMINISTRATION_GHN_WARD_MAPPING_VIEW to read, ADMINISTRATION_GHN_WARD_MAPPING_MANAGE to change)',
  },
  ADMIN_INVENTORY: {
    name: 'Inventory',
    description:
      'Back-office stock per Variant, movement ledger, adjustments and stock counts (needs OPERATIONS_INVENTORY_VIEW to read, OPERATIONS_INVENTORY_MANAGE to change)',
  },
  ADMIN_SETTINGS: {
    name: 'Admin CMS — Settings',
    description:
      'Operational settings: fallback shipping fee, free shipping threshold and COD limit; every edit audited, history newest first (needs ADMINISTRATION_SETTINGS_VIEW to read, ADMINISTRATION_SETTINGS_MANAGE to change)',
  },
  ADMIN_AUDIT_LOGS: {
    name: 'Admin CMS — Audit logs',
    description:
      'Back-office write log: who changed what, before and after, filtered by actor, entity and time (needs ADMINISTRATION_AUDIT_LOG_VIEW)',
  },
  ADMIN_DATA_ACCESS_LOGS: {
    name: 'Admin CMS — Data access logs',
    description:
      'Who opened a customer or order detail or searched by phone, and when; phone searches keep only an HMAC (needs ADMINISTRATION_DATA_ACCESS_LOG_VIEW)',
  },
  STOREFRONT_CONSENTS: {
    name: 'Storefront — Consents',
    description: "Signed-in customer's marketing email choice: read, give, change or withdraw; every change is kept as consent evidence",
  },
  HEALTH: {
    name: 'Health',
    description: 'Liveness/readiness probes — public, readiness depends on Postgres only',
  },
} as const;
