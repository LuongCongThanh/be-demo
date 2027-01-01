import type { RefundView } from '#src/modules/returns-refunds/models/refund.model.js';
import type { RefundDto } from '#src/modules/returns-refunds/admin/dto/refund.dto.js';

/** Allow-list: chỉ các trường dưới đây ra khỏi API, kể cả khi model có thêm trường. */
export function toRefundDto(refund: RefundView): RefundDto {
  return {
    id: refund.id,
    orderId: refund.orderId,
    orderNumber: refund.orderNumber,
    returnId: refund.returnId,
    reason: refund.reason,
    amount: Number(refund.amount),
    status: refund.status,
    gateway: refund.gateway,
    gatewayTxnRef: refund.gatewayTxnRef,
    gatewayRefundRef: refund.gatewayRefundRef,
    bankTransferRef: refund.bankTransferRef,
    receivingAccountLast4: refund.receivingAccountLast4,
    refundedAt: refund.refundedAt,
    createdAt: refund.createdAt,
  };
}
