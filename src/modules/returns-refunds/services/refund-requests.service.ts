import { Injectable } from '@nestjs/common';
import { ConflictError } from '#src/common/errors/business-errors.js';
import { PaymentService } from '#src/modules/payment/services/payment.service.js';
import { RefundRepository } from '#src/modules/returns-refunds/services/contracts/refund.repository.js';
import { RefundReason, type Refund, type RefundSource } from '#src/modules/returns-refunds/models/refund.model.js';

/**
 * Tạo yêu cầu Hoàn tiền (BR-REF-01, BR-REF-06). `payment` khoá dòng nguồn tiền trước khi trả, nên các yêu cầu song song trên
 * cùng khoản tiền tính tổng lần lượt. Mọi hàm chạy trong giao dịch của caller.
 */
@Injectable()
export class RefundRequestsService {
  constructor(
    private readonly refunds: RefundRepository,
    private readonly payments: PaymentService,
  ) {}

  /** Đổi trả được chấp nhận: gắn vào khoản tiền đã nhận của đơn (Thanh toán online hoặc Khoản thu COD). */
  async requestForReturn(orderId: string, returnId: string, amount: bigint): Promise<Refund> {
    const source = await this.payments.lockOrderReceipt(orderId);
    if (!source) {
      throw new ConflictError('No money has been received for this order, so nothing can be refunded', { code: 'refund_exceeds_received' });
    }
    return this.request(source, RefundReason.RETURN_ACCEPTED, amount, returnId);
  }

  /** Cùng `(nguồn tiền, reason, returnId)` trả yêu cầu đã có; vượt số đã nhận ném `ConflictError`, không ghi gì. */
  async request(source: RefundSource, reason: RefundReason, amount: bigint, returnId: string | null): Promise<Refund> {
    const existing = await this.refunds.findOperation(source, reason, returnId);
    if (existing) return existing;
    const committed = await this.refunds.sumOf(source);
    if (committed + amount > source.amountReceived) {
      throw new ConflictError(`Refunds would exceed the amount received: ${source.amountReceived - committed} VND is left to refund`, {
        code: 'refund_exceeds_received',
      });
    }
    return this.refunds.create({ source, reason, amount, returnId });
  }
}
