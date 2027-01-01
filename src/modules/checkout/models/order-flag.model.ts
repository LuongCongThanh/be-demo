/** Cùng giá trị với enum Prisma `OrderFlagType` (11-database §4.6). Cờ báo Staff một đơn cần xử lý tay. */
export const OrderFlagType = {
  SHIPPING_FEE_FALLBACK: 'SHIPPING_FEE_FALLBACK',
  AMOUNT_MISMATCH: 'AMOUNT_MISMATCH',
  UNEXPECTED_PAYMENT: 'UNEXPECTED_PAYMENT',
  SHIPMENT_CREATION_FAILED: 'SHIPMENT_CREATION_FAILED',
  SHIPMENT_EXCEPTION: 'SHIPMENT_EXCEPTION',
} as const;
export type OrderFlagType = (typeof OrderFlagType)[keyof typeof OrderFlagType];

/**
 * `details.reason` của Cờ `SHIPMENT_CREATION_FAILED` khi phường giao hàng chưa ánh xạ sang GHN (US-1004). GHN không có mã cho
 * tên phường sai, nên đây là nguyên nhân có thể, không chắc chắn; `details.error` giữ lời GHN.
 */
export const GHN_WARD_UNMAPPED = 'ghn_ward_unmapped';

/** `details.reason` của Cờ `SHIPMENT_EXCEPTION` khi GHN không cho huỷ Vận đơn của đơn đã huỷ (T14): hàng có thể vẫn được giao. */
export const GHN_CANCEL_REFUSED = 'ghn_cancel_refused';

/** `details` không chứa dữ liệu cá nhân: lỗi GHN, lý do. */
export interface NewOrderFlag {
  orderId: string;
  type: OrderFlagType;
  details: Record<string, string | boolean | number>;
}

/** Cờ chưa gỡ hiện ở chi tiết đơn back-office. */
export interface OpenOrderFlag {
  id: string;
  type: OrderFlagType;
  details: Record<string, unknown> | null;
  createdAt: Date;
}

/** Một Cờ của đơn khi Staff gỡ. */
export interface OrderFlagState {
  id: string;
  type: OrderFlagType;
  resolvedAt: Date | null;
}

export interface FlagResolution {
  resolvedById: string;
  resolvedAt: Date;
}
