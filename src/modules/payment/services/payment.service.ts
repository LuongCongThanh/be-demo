import { Injectable } from '@nestjs/common';
import { ConflictError, NotFoundError } from '#src/common/errors/business-errors.js';
import { Clock } from '#src/infrastructure/clock/clock.port.js';
import { PaymentGatewayClient } from '#src/modules/payment/services/contracts/payment-gateway.port.js';
import { PaymentRepository } from '#src/modules/payment/services/contracts/payment.repository.js';
import { CodCollectionRepository } from '#src/modules/payment/services/contracts/cod-collection.repository.js';
import { CodCollectionStatus, type CodCollection, type CodReceivableOrder } from '#src/modules/payment/models/cod-collection.model.js';
import { canStartAttempt, newGatewayTxnRef, paymentLinkExpiresAt } from '#src/modules/payment/models/payment-window.js';
import {
  PaymentStatus,
  type MoneyReceipt,
  type PayableOrder,
  type Payment,
  type PaymentGatewayName,
  type PaymentLink,
  type PaymentReference,
  type ReceivedNotification,
} from '#src/modules/payment/models/payment.model.js';

/**
 * Class công khai duy nhất của `PaymentModule` (`checkout` và `returns-refunds` gọi). Không đọc hay ghi bảng của module khác:
 * dữ liệu Đơn hàng do checkout truyền vào. Hàm ghi DB tự nhập vào giao dịch đang mở của caller;
 * hàm gọi Cổng (`issueLink`) không được gọi trong `TransactionRunner.run()`.
 */
@Injectable()
export class PaymentService {
  constructor(
    private readonly payments: PaymentRepository,
    private readonly gateways: PaymentGatewayClient,
    private readonly codCollections: CodCollectionRepository,
    private readonly clock: Clock,
  ) {}

  /** Khoản thu COD `PENDING` của đơn vừa đặt (T2), số tiền = Tổng tiền đơn (BR-SHP-07). Gọi trong giao dịch đặt đơn. */
  createCodReceivable(order: CodReceivableOrder): Promise<CodCollection> {
    return this.codCollections.createPending(order.id, order.total);
  }

  /**
   * Huỷ khoản thu COD khi huỷ đơn (T7, T9, T12, T14). `true` khi lời gọi này đổi `PENDING` → `CANCELLED`;
   * đã `CANCELLED` (lời gọi khác thắng trước) → `false`, không đổi gì; đã thu → `ConflictError`.
   */
  cancelCodReceivable(orderId: string): Promise<boolean> {
    return this.changeCodReceivable(orderId, CodCollectionStatus.CANCELLED, null);
  }

  /** Ghi đã thu khi GHN báo giao thành công (T11, Ticket 32). Lặp → `false`; khoản thu đã huỷ → `ConflictError`. */
  markCodCollected(orderId: string): Promise<boolean> {
    return this.changeCodReceivable(orderId, CodCollectionStatus.COLLECTED, this.clock.now());
  }

  private async changeCodReceivable(
    orderId: string,
    to: typeof CodCollectionStatus.CANCELLED | typeof CodCollectionStatus.COLLECTED,
    collectedAt: Date | null,
  ): Promise<boolean> {
    if (await this.codCollections.changeFromPending(orderId, to, collectedAt)) return true;
    const status = await this.codCollections.findStatus(orderId);
    // Mọi đơn COD có một khoản thu (đặt đơn tạo, migration backfill): thiếu là lỗi dữ liệu, để caller rollback.
    if (!status) throw new Error(`COD receivable missing for order ${orderId}`);
    if (status === to) return false;
    throw new ConflictError(`COD receivable is ${status}; it cannot become ${to}`);
  }

  /**
   * Khoá và trả khoản tiền đã nhận của đơn (BR-REF-01): Khoản thu COD đã thu, hoặc Thanh toán thành công đầu tiên. `null` khi
   * chưa nhận tiền. Gọi trong giao dịch: khoá giữ tới khi caller ghi xong Hoàn tiền (04-data-flows §5).
   */
  async lockOrderReceipt(orderId: string): Promise<MoneyReceipt | null> {
    const collection = await this.codCollections.lockByOrder(orderId);
    if (!collection) return this.payments.lockFirstSucceeded(orderId);
    if (collection.status !== CodCollectionStatus.COLLECTED) return null;
    return { kind: 'COD_COLLECTION', id: collection.id, orderId, amountReceived: collection.amount };
  }

  /** Khoá và trả số tiền một Thanh toán đã nhận, kể cả khi không khớp đơn (BR-PAY-04, BR-PAY-05). Gọi trong giao dịch. */
  lockPaymentReceipt(paymentId: string): Promise<MoneyReceipt | null> {
    return this.payments.lockCaptured(paymentId);
  }

  /** Cổng và mã giao dịch gốc theo id Thanh toán. */
  async describePayments(paymentIds: string[]): Promise<Map<string, PaymentReference>> {
    return new Map((await this.payments.findReferences(paymentIds)).map((reference) => [reference.id, reference]));
  }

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
