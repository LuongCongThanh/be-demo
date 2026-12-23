import { Injectable } from '@nestjs/common';
import { ConflictError, NotFoundError } from '#src/common/errors/business-errors.js';
import { Clock } from '#src/infrastructure/clock/clock.port.js';
import { PaymentGatewayClient } from '#src/modules/payment/services/contracts/payment-gateway.port.js';
import { PaymentRepository } from '#src/modules/payment/services/contracts/payment.repository.js';
import { canStartAttempt, newGatewayTxnRef, paymentLinkExpiresAt } from '#src/modules/payment/models/payment-window.js';
import {
  PaymentStatus,
  type PayableOrder,
  type Payment,
  type PaymentGatewayName,
  type PaymentLink,
  type ReceivedNotification,
} from '#src/modules/payment/models/payment.model.js';

/**
 * Class công khai duy nhất của `PaymentModule` (checkout gọi). Không đọc hay ghi bảng của module khác:
 * dữ liệu Đơn hàng do checkout truyền vào. Hàm ghi DB tự nhập vào giao dịch đang mở của caller;
 * hàm gọi Cổng (`issueLink`) không được gọi trong `TransactionRunner.run()`.
 */
@Injectable()
export class PaymentService {
  constructor(
    private readonly payments: PaymentRepository,
    private readonly gateways: PaymentGatewayClient,
    private readonly clock: Clock,
  ) {}

  /**
   * Ghi một lần thử `PENDING` cho Đơn hàng (chưa gọi Cổng). Mọi lần thử hết hạn cùng lúc, 10 phút sau khi
   * đặt đơn; từ phút thứ 7 ném `ConflictError`. Checkout kiểm Đơn còn `PENDING_PAYMENT` trước khi gọi.
   */
  async startAttempt(order: PayableOrder, gateway: PaymentGatewayName): Promise<Payment> {
    if (!canStartAttempt(order.placedAt, this.clock.now())) {
      throw new ConflictError('Payment attempts for this order are closed; the payment window has ended');
    }
    return this.payments.create({
      orderId: order.id,
      gateway,
      gatewayTxnRef: newGatewayTxnRef(order.orderNumber),
      amountRequested: order.total,
      paymentUrlExpiresAt: paymentLinkExpiresAt(order.placedAt),
    });
  }

  /**
   * Lấy link thanh toán của lần thử, gọi Cổng nếu chưa có. Gọi lại (retry sau timeout) dùng cùng mã giao
   * dịch và trả lại link đã lưu, không sinh lần thử mới.
   */
  async issueLink(paymentId: string, orderNumber: string, clientIp: string): Promise<PaymentLink> {
    const payment = await this.payments.findById(paymentId);
    if (!payment) throw new NotFoundError('Payment attempt not found');
    if (payment.status !== PaymentStatus.PENDING) throw new ConflictError('Payment attempt is no longer pending');
    if (this.clock.now() >= payment.paymentUrlExpiresAt) throw new ConflictError('Payment link has expired');
    if (payment.paymentUrl) return toLink(payment, payment.paymentUrl);

    const paymentUrl = await this.gateways.createPaymentLink(payment.gateway, {
      paymentId: payment.id,
      gatewayTxnRef: payment.gatewayTxnRef,
      orderNumber,
      amount: payment.amountRequested,
      createdAt: payment.createdAt,
      expiresAt: payment.paymentUrlExpiresAt,
      clientIp,
    });
    const saved = await this.payments.savePaymentUrl(payment.id, paymentUrl);
    return toLink(saved, saved.paymentUrl ?? paymentUrl);
  }

  /**
   * Xác minh chữ ký IPN (sai → `InvalidInputError`, không ghi gì) rồi ghi inbox theo `(gateway, dedupKey)`.
   * `duplicate: true` chỉ khi thông báo cùng khoá đã được xử lý xong (`markNotificationProcessed`): caller bỏ
   * qua. Đã nhận mà chưa xử lý xong (lần trước lỗi giữa chừng) thì trả `duplicate: false` để xử lý lại.
   * Caller gọi hàm này, áp dụng tác động nghiệp vụ và `markNotificationProcessed` trong cùng một giao dịch.
   */
  async receiveNotification(gateway: PaymentGatewayName, payload: unknown): Promise<ReceivedNotification> {
    const result = this.gateways.verifyNotification(gateway, payload);
    const payment = await this.payments.findByTxnRef(result.gatewayTxnRef);
    const notification = await this.payments.addNotification({
      gateway,
      dedupKey: result.dedupKey,
      paymentId: payment?.id ?? null,
      rawPayload: payload,
    });
    return { notificationId: notification.id, result, payment, duplicate: notification.processedAt !== null };
  }

  /** Đánh dấu thông báo đã áp dụng xong; gọi trong cùng giao dịch với tác động nghiệp vụ. */
  async markNotificationProcessed(notificationId: string): Promise<void> {
    await this.payments.markNotificationProcessed(notificationId, this.clock.now());
  }
}

function toLink(payment: Payment, paymentUrl: string): PaymentLink {
  return { paymentId: payment.id, gateway: payment.gateway, paymentUrl, expiresAt: payment.paymentUrlExpiresAt };
}
