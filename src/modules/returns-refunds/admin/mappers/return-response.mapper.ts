import type { ReturnView } from '#src/modules/returns-refunds/services/return-requests.service.js';
import type { ReturnDto } from '#src/modules/returns-refunds/admin/dto/return-response.dto.js';

/** Allow-list: chỉ các trường dưới đây ra khỏi API, kể cả khi model có thêm trường. */
export function toReturnDto(record: ReturnView): ReturnDto {
  const { refund } = record;
  return {
    id: record.id,
    orderId: record.orderId,
    status: record.status,
    requestedAt: record.requestedAt,
    channel: record.channel,
    reason: record.reason,
    returnShippingPaidBy: record.returnShippingPaidBy,
    notes: record.notes,
    receivedAt: record.receivedAt,
    decidedAt: record.decidedAt,
    items: record.items.map((item) => ({
      id: item.id,
      orderItemId: item.orderItemId,
      quantityReturned: item.quantityReturned,
      quantityAccepted: item.quantityAccepted,
      restock: item.restock,
      refundAmount: item.refundAmount === null ? null : Number(item.refundAmount),
    })),
    refund: refund ? { id: refund.id, amount: Number(refund.amount), status: refund.status } : null,
  };
}
