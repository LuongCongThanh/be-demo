import type { OrderLineSnapshot } from '#src/modules/returns-refunds/models/order-snapshot.model.js';
import { ReturnReason, ReturnStatus, type ReturnRecord } from '#src/modules/returns-refunds/models/return.model.js';

/** Hạn Đổi trả: đủ 7 × 24 giờ từ lúc Đã giao (BR-RET-01.1). */
export const RETURN_WINDOW_MS = 7 * 24 * 60 * 60_000;

/** Đúng mốc 7 × 24 giờ vẫn còn hạn. */
export function isWithinReturnWindow(deliveredAt: Date, requestedAt: Date): boolean {
  return requestedAt.getTime() <= deliveredAt.getTime() + RETURN_WINDOW_MS;
}

/** Giảm trên 50% so với Giá bán lúc đặt, số nguyên nên không làm tròn (BR-PRC-04, BR-RET-03). Đúng 50% thì không. */
export function isDeeplyDiscounted({ listPrice, unitPrice }: Pick<OrderLineSnapshot, 'listPrice' | 'unitPrice'>): boolean {
  return (listPrice - unitPrice) * 2n > listPrice;
}

/** BR-RET-03: hàng giảm trên 50% chỉ không Đổi trả được khi lý do là theo nhu cầu. */
export function isReasonAllowed(reason: ReturnReason, line: Pick<OrderLineSnapshot, 'listPrice' | 'unitPrice'>): boolean {
  return reason !== ReturnReason.CHANGED_MIND || !isDeeplyDiscounted(line);
}

export type ReturnShippingPayer = 'SHOP' | 'CUSTOMER';

/** Suy ra từ lý do, không lưu cột (BR-RET-06). Phí xử lý ngoài hệ thống, không cộng vào Hoàn tiền. */
export function returnShippingPaidBy(reason: ReturnReason): ReturnShippingPayer {
  return reason === ReturnReason.CHANGED_MIND ? 'CUSTOMER' : 'SHOP';
}

/** Số đã chấp nhận của một dòng đơn, tính từ các Đổi trả `ACCEPTED`, đã hoàn tiền hay chưa (mốc `k` của BR-RET-07). */
export function acceptedQuantity(orderItemId: string, returns: readonly ReturnRecord[]): number {
  return sumLines(orderItemId, returns, ({ status }) => status === ReturnStatus.ACCEPTED, 'quantityAccepted');
}

/** Số còn ghi nhận Đổi trả được: số đặt trừ phần đã chấp nhận và phần đang chờ ở yêu cầu khác. */
export function returnableQuantity(line: Pick<OrderLineSnapshot, 'id' | 'quantity'>, returns: readonly ReturnRecord[]): number {
  const isUndecided = ({ status }: ReturnRecord) => status === ReturnStatus.RECORDED || status === ReturnStatus.RECEIVED;
  return line.quantity - acceptedQuantity(line.id, returns) - sumLines(line.id, returns, isUndecided, 'quantityReturned');
}

/** Hoàn lũy kế `F(k) = (N × k) // q`, với `N` là tiền hàng thực trả của dòng sau Voucher, không có Phí ship. */
export function cumulativeRefund(line: Pick<OrderLineSnapshot, 'unitPrice' | 'quantity' | 'voucherDiscount'>, accepted: number): bigint {
  const paid = line.unitPrice * BigInt(line.quantity) - line.voucherDiscount;
  return (paid * BigInt(accepted)) / BigInt(line.quantity);
}

/** Số hoàn khi chấp nhận thêm `accepted` sản phẩm sau `acceptedBefore`: `F(k + n) − F(k)` (BR-RET-07). */
export function lineRefund(
  line: Pick<OrderLineSnapshot, 'unitPrice' | 'quantity' | 'voucherDiscount'>,
  acceptedBefore: number,
  accepted: number,
): bigint {
  return cumulativeRefund(line, acceptedBefore + accepted) - cumulativeRefund(line, acceptedBefore);
}

function sumLines(
  orderItemId: string,
  returns: readonly ReturnRecord[],
  counts: (record: ReturnRecord) => boolean,
  quantity: 'quantityReturned' | 'quantityAccepted',
): number {
  return returns
    .filter(counts)
    .flatMap(({ items }) => items)
    .filter((item) => item.orderItemId === orderItemId)
    .reduce((sum, item) => sum + (item[quantity] ?? 0), 0);
}
