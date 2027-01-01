import type { MoneyReceipt, NewPayment, Payment, PaymentGatewayName, PaymentReference } from '#src/modules/payment/models/payment.model.js';

export interface NewPaymentNotification {
  gateway: PaymentGatewayName;
  dedupKey: string;
  paymentId: string | null;
  rawPayload: unknown;
}

/** Bảng `payments` và `payment_notifications`. Tự tham gia giao dịch đang mở. */
export abstract class PaymentRepository {
  abstract create(payment: NewPayment): Promise<Payment>;
  abstract findById(id: string): Promise<Payment | null>;
  abstract findByTxnRef(gatewayTxnRef: string): Promise<Payment | null>;
  /** Ghi URL cho lần thử chưa có URL; trả lần thử sau khi ghi (URL đã có thì giữ URL cũ). */
  abstract savePaymentUrl(id: string, paymentUrl: string): Promise<Payment>;
  /**
   * Thêm thông báo vào inbox, hoặc trả dòng đã có cùng `(gateway, dedupKey)` (không ném lỗi unique).
   * `processedAt` khác `null` nghĩa là thông báo đó đã được áp dụng xong.
   */
  abstract addNotification(notification: NewPaymentNotification): Promise<{ id: string; processedAt: Date | null }>;
  abstract markNotificationProcessed(id: string, processedAt: Date): Promise<void>;
  /** Khoá Thanh toán `SUCCEEDED` sớm nhất của đơn, khoản đã đưa đơn vào `PLACED`; `null` khi chưa có. Trong giao dịch. */
  abstract lockFirstSucceeded(orderId: string): Promise<MoneyReceipt | null>;
  /** Khoá Thanh toán đã thu được tiền, ở mọi trạng thái; `null` khi chưa thu đồng nào. Trong giao dịch. */
  abstract lockCaptured(paymentId: string): Promise<MoneyReceipt | null>;
  abstract findReferences(ids: string[]): Promise<PaymentReference[]>;
}
