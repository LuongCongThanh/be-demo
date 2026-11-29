import type { GatewayPaymentResult, PaymentGatewayName } from '#src/modules/payment/domain/payment.model.js';

export interface PaymentLinkRequest {
  paymentId: string;
  gatewayTxnRef: string;
  orderNumber: string;
  amount: bigint;
  /** Lúc tạo lần thử; VNPay dùng làm `vnp_CreateDate` và querydr gửi lại đúng giá trị này. */
  createdAt: Date;
  expiresAt: Date;
  clientIp: string;
}

export interface PaymentLookup {
  gatewayTxnRef: string;
  orderNumber: string;
  createdAt: Date;
}

/**
 * Hợp đồng chung cho VNPay và MoMo. Adapter tự đọc cấu hình merchant, Return URL và IPN URL.
 * Lỗi: cấu hình thiếu hoặc Cổng không trả lời đúng → `UnavailableError`; thông báo sai chữ ký,
 * sai merchant hay thiếu trường → `InvalidInputError`. Không gọi trong `TransactionRunner.run()`.
 */
export abstract class PaymentGatewayClient {
  abstract createPaymentLink(gateway: PaymentGatewayName, request: PaymentLinkRequest): Promise<string>;
  /** Thuần (không I/O): xác minh chữ ký và đọc kết quả từ body IPN. */
  abstract verifyNotification(gateway: PaymentGatewayName, payload: unknown): GatewayPaymentResult;
  /** Hỏi Cổng trạng thái một lần thử (Đối soát). */
  abstract queryPayment(gateway: PaymentGatewayName, lookup: PaymentLookup): Promise<GatewayPaymentResult>;
}
