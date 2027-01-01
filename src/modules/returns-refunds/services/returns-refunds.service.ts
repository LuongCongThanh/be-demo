import { Injectable } from '@nestjs/common';
import { NotFoundError } from '#src/common/errors/business-errors.js';
import { TransactionRunner } from '#src/infrastructure/database/transaction-runner.port.js';
import { PaymentService } from '#src/modules/payment/services/payment.service.js';
import { OrderDirectory } from '#src/modules/returns-refunds/services/contracts/order-directory.port.js';
import { ReturnRepository } from '#src/modules/returns-refunds/services/contracts/return.repository.js';
import { RefundRequestsService } from '#src/modules/returns-refunds/services/refund-requests.service.js';
import { RefundReason, RefundSourceKind } from '#src/modules/returns-refunds/models/refund.model.js';

/**
 * Class công khai duy nhất của `returns-refunds`, `checkout` gọi. Các hàm tạo Hoàn tiền tự nhập vào giao dịch đang mở của
 * caller, khoá đơn trước nguồn tiền như quyết định Đổi trả (04-data-flows §5), và gọi lại cho cùng thao tác không tạo thêm yêu cầu (BR-REF-06).
 */
@Injectable()
export class ReturnsRefundsService {
  constructor(
    private readonly returns: ReturnRepository,
    private readonly orders: OrderDirectory,
    private readonly payments: PaymentService,
    private readonly refundRequests: RefundRequestsService,
    private readonly transactionRunner: TransactionRunner,
  ) {}

  /** Đơn còn Đổi trả đang mở (business/05 §4.4), nên chưa được Hoàn tất (T13). Gọi khi đã khoá đơn. */
  hasOpen(orderId: string): Promise<boolean> {
    return this.returns.hasOpen(orderId);
  }

  /**
   * Đơn đã thanh toán online bị huỷ hoặc Hoàn hàng: hoàn toàn bộ Tổng tiền đơn, kể cả Phí ship (BR-REF-05). Trả id yêu cầu;
   * `null` khi đơn COD hoặc chưa có Thanh toán thành công, vì không có gì để hoàn (BR-REF-04.1).
   */
  requestFullRefund(orderId: string, reason: typeof RefundReason.ORDER_CANCELLED | typeof RefundReason.RETURNED_TO_SENDER): Promise<string | null> {
    return this.transactionRunner.run(async () => {
      const order = await this.orders.lock(orderId);
      if (!order) throw new NotFoundError('Order not found');
      const source = await this.payments.lockOrderReceipt(orderId);
      if (source?.kind !== RefundSourceKind.PAYMENT) return null;
      return (await this.refundRequests.request(source, reason, order.total, null)).id;
    });
  }

  /** Tiền về sai số hoặc cho đơn không còn chờ thanh toán: hoàn đúng số tiền Thanh toán đó đã nhận (BR-PAY-04, BR-PAY-05). */
  requestPaymentRefund(paymentId: string, reason: typeof RefundReason.AMOUNT_MISMATCH | typeof RefundReason.UNEXPECTED_PAYMENT): Promise<string> {
    return this.transactionRunner.run(async () => {
      const payment = (await this.payments.describePayments([paymentId])).get(paymentId);
      if (payment) await this.orders.lock(payment.orderId);
      const source = payment && (await this.payments.lockPaymentReceipt(paymentId));
      if (!source) throw new NotFoundError('Payment has not received any money');
      return (await this.refundRequests.request(source, reason, source.amountReceived, null)).id;
    });
  }
}
