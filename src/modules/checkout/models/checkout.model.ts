/** Cùng giá trị và thứ tự với enum Prisma (`infrastructure/checkout-prisma.ts` kiểm lúc biên dịch). */
export const OrderStatus = {
  PENDING_PAYMENT: 'PENDING_PAYMENT',
  PLACED: 'PLACED',
  CONFIRMED: 'CONFIRMED',
  PACKING: 'PACKING',
  SHIPPING: 'SHIPPING',
  DELIVERED: 'DELIVERED',
  COMPLETED: 'COMPLETED',
  CANCELLED: 'CANCELLED',
  RETURNED_TO_SENDER: 'RETURNED_TO_SENDER',
} as const;
export type OrderStatus = (typeof OrderStatus)[keyof typeof OrderStatus];

export const PaymentMethod = { COD: 'COD', ONLINE: 'ONLINE' } as const;
export type PaymentMethod = (typeof PaymentMethod)[keyof typeof PaymentMethod];

/** Hàng của đơn bị huỷ khi Đang giao (T14, business/05 §4.7). Cùng giá trị với enum Prisma. */
export const GoodsAtCancel = { NOT_LEFT_WAREHOUSE: 'NOT_LEFT_WAREHOUSE', LOST_OR_DAMAGED: 'LOST_OR_DAMAGED' } as const;
export type GoodsAtCancel = (typeof GoodsAtCancel)[keyof typeof GoodsAtCancel];

/** Đầu vào đã chuẩn hoá; lưu nguyên trong Tính thử (JSON) để đặt đơn tính lại. */
export interface CheckoutInput {
  items: { variantId: string; quantity: number }[];
  contactName: string;
  contactPhone: string;
  contactEmail?: string;
  shippingProvinceCode: string;
  shippingWardCode: string;
  shippingAddress: string;
  voucherCode?: string;
}

export interface CheckoutLine {
  variantId: string;
  productName: string;
  sku: string;
  sizeName: string;
  colorName: string;
  quantity: number;
  listPrice: number;
  unitPrice: number;
  lineTotal: number;
  availableQuantity: number;
  weightGrams: number;
}

/** Bản chụp Voucher lúc tính (cùng trường với `VoucherService.evaluate`; nằm trong dấu vân tay ADR-0013). */
export interface CheckoutVoucher {
  id: string;
  code: string;
  type: 'PERCENT' | 'FIXED';
  value: number;
  maxDiscount: number | null;
  minSubtotal: number;
  totalLimit: number | null;
  perBuyerLimit: number | null;
  usedCount: number;
  startsAt: Date;
  endsAt: Date;
  isActive: boolean;
}

export interface CheckoutCalculation {
  lines: CheckoutLine[];
  voucher: CheckoutVoucher | null;
  subtotal: number;
  discount: number;
  shippingFee: number;
  /** Phí ship là Phí ship dự phòng vì không có phí của GHN (BR-SHP-02). */
  shippingFeeFallback: boolean;
  total: number;
  /** Hạn mức COD lúc tính (Cấu hình vận hành, Ticket 89); thuộc fingerprint. */
  codLimit: number;
  totalWeightGrams: number;
  fingerprint: string;
}

export interface CheckoutQuote {
  id: string;
  userId: string | null;
  input: CheckoutInput;
  lines: CheckoutLine[];
  subtotal: number;
  discount: number;
  fingerprint: string;
  expiresAt: Date;
}

export interface NewCheckoutQuote {
  /** Tính thử mới luôn có chủ (BR-ORD-12); `CheckoutQuote.userId` null chỉ còn ở dữ liệu lịch sử. */
  userId: string;
  input: CheckoutInput;
  lines: CheckoutLine[];
  subtotal: bigint;
  discount: bigint;
  shippingFee: bigint;
  total: bigint;
  fingerprint: string;
  expiresAt: Date;
}

export interface NewOrderItem {
  variantId: string;
  productName: string;
  sku: string;
  sizeName: string;
  colorName: string;
  listPrice: bigint;
  unitPrice: bigint;
  quantity: number;
  lineTotal: bigint;
  voucherDiscount: bigint;
}

export interface NewOrder {
  orderNumber: string;
  quoteId: string;
  /** Đơn mới luôn gắn Tài khoản đặt (BR-ORD-12); `orders.user_id` vẫn nullable cho Đơn hàng lịch sử. */
  userId: string;
  status: OrderStatus;
  paymentMethod: PaymentMethod;
  contactName: string;
  contactPhone: string;
  contactEmail: string | null;
  shippingProvinceCode: string;
  shippingWardCode: string;
  shippingAddress: string;
  subtotal: bigint;
  discountAmount: bigint;
  shippingFee: bigint;
  shippingFeeFallback: boolean;
  total: bigint;
  totalWeightGrams: number;
  items: NewOrderItem[];
}

/** Kết quả tạo đơn: trùng `order_number` được báo riêng để sinh Mã đơn khác (BR-ORD-03). */
export type CreateOrderResult = { kind: 'created'; order: PlacedOrder } | { kind: 'duplicate-order-number' };

export interface PlacedOrder {
  id: string;
  orderNumber: string;
  status: OrderStatus;
  paymentMethod: PaymentMethod;
  subtotal: bigint;
  discountAmount: bigint;
  shippingFee: bigint;
  total: bigint;
  placedAt: Date;
}

/** Kết quả Tính thử trả cho lớp HTTP (controller map sang `CheckoutQuoteResponseDto`). */
export interface CheckoutQuoteResult {
  quoteId: string;
  calculation: CheckoutCalculation;
  expiresAt: Date;
  voucherCode?: string;
}

/**
 * Xác nhận đơn vừa đặt, tiền đã đổi sang number. Đây cũng là JSON lưu trong `idempotency_keys.response`
 * để replay (khi đó `placedAt` là chuỗi ISO): giữ đúng trường và thứ tự.
 */
export interface OrderConfirmation {
  id: string;
  orderNumber: string;
  status: OrderStatus;
  paymentMethod: PaymentMethod;
  subtotal: number;
  discount: number;
  shippingFee: number;
  total: number;
  placedAt: Date;
}
