/** Cùng giá trị với enum Prisma (`infrastructure/payment-prisma.ts` kiểm lúc biên dịch). */
export const PaymentGatewayName = { VNPAY: 'VNPAY', MOMO: 'MOMO' } as const;
export type PaymentGatewayName = (typeof PaymentGatewayName)[keyof typeof PaymentGatewayName];

export const PaymentStatus = {
  PENDING: 'PENDING',
  SUCCEEDED: 'SUCCEEDED',
  FAILED: 'FAILED',
  EXPIRED: 'EXPIRED',
} as const;
export type PaymentStatus = (typeof PaymentStatus)[keyof typeof PaymentStatus];

/** Một lần thử thanh toán online (BR-PAY-01). Tiền là số nguyên VND. */
export interface Payment {
  id: string;
  orderId: string;
  gateway: PaymentGatewayName;
  gatewayTxnRef: string;
  amountRequested: bigint;
  status: PaymentStatus;
  paymentUrl: string | null;
  paymentUrlExpiresAt: Date;
  createdAt: Date;
}

export interface NewPayment {
  orderId: string;
  gateway: PaymentGatewayName;
  gatewayTxnRef: string;
  amountRequested: bigint;
  paymentUrlExpiresAt: Date;
}

/** Phần của Đơn hàng mà `payment` cần; checkout truyền vào, `payment` không đọc bảng `orders`. */
export interface PayableOrder {
  id: string;
  orderNumber: string;
  total: bigint;
  placedAt: Date;
}

export interface PaymentLink {
  paymentId: string;
  gateway: PaymentGatewayName;
  paymentUrl: string;
  expiresAt: Date;
}

/**
 * Kết quả Cổng báo cho một lần thử. Chỉ `CAPTURED` là bằng chứng đã thu tiền (BR-PAY-02, BR-PAY-04).
 * `dedupKey` dựng từ mã giao dịch và kết quả của Cổng: cùng một thông báo gửi lại có cùng khoá (BR-PAY-03).
 */
export type GatewayPaymentStatus = 'CAPTURED' | 'PENDING' | 'FAILED';

export interface GatewayPaymentResult {
  gatewayTxnRef: string;
  dedupKey: string;
  status: GatewayPaymentStatus;
  amountCaptured?: bigint;
  gatewayTxnId?: string;
}

/** Thông báo đã xác minh chữ ký và đã ghi inbox; `duplicate` = cùng khoá đã xử lý xong, không xử lý lại. */
export interface ReceivedNotification {
  notificationId: string;
  result: GatewayPaymentResult;
  payment: Payment | null;
  duplicate: boolean;
}
