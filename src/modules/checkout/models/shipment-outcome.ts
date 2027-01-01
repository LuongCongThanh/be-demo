import { OrderStatus, type PaymentMethod } from '#src/modules/checkout/models/checkout.model.js';
import { findTransition, type OrderTransition } from '#src/modules/checkout/models/order-transitions.js';

/** Kết quả một sự kiện GHN đòi đổi đơn (cùng giá trị với `ShipmentOutcome` của `fulfillment`, trừ `progress`). */
export type GhnOrderOutcome = 'delivered' | 'returned' | 'incident' | 'cancelled';

export type ShipmentOutcomeDecision =
  | { action: 'transition'; transition: OrderTransition }
  | { action: 'flag' }
  /** Đơn chưa `SHIPPING` (T10 chưa xong): thử lại sau. */
  | { action: 'wait' }
  | { action: 'skip'; reason: 'already_applied' | 'contradiction' };

const BEFORE_SHIPPING: ReadonlySet<OrderStatus> = new Set([
  OrderStatus.PENDING_PAYMENT,
  OrderStatus.PLACED,
  OrderStatus.CONFIRMED,
  OrderStatus.PACKING,
]);

const TARGET: Readonly<Partial<Record<GhnOrderOutcome, OrderStatus>>> = {
  delivered: OrderStatus.DELIVERED,
  returned: OrderStatus.RETURNED_TO_SENDER,
};

/**
 * Áp dụng một sự kiện GHN vào đơn (04-data-flows §9.3, spec 128 Q1, Q10): đã giao → T11, hoàn → T12, sự cố hay GHN tự huỷ
 * → Cờ (đơn giữ `SHIPPING` cho T14 của Staff). Tới trước T10 thì chờ; lặp lại kết quả đơn đã có hoặc mâu thuẫn với trạng
 * thái cuối thì bỏ qua.
 */
export function decideShipmentOutcome(
  order: { status: OrderStatus; paymentMethod: PaymentMethod },
  outcome: GhnOrderOutcome,
): ShipmentOutcomeDecision {
  if (BEFORE_SHIPPING.has(order.status)) return { action: 'wait' };
  // GHN báo đã huỷ Vận đơn của đơn đã huỷ: đúng việc hệ thống yêu cầu (T14, §4.5), không cần Staff xử lý.
  if (outcome === 'cancelled' && order.status === OrderStatus.CANCELLED) return { action: 'skip', reason: 'already_applied' };
  const target = TARGET[outcome];
  if (!target) {
    const flaggable = order.status === OrderStatus.SHIPPING || order.status === OrderStatus.CANCELLED;
    return flaggable ? { action: 'flag' } : { action: 'skip', reason: 'contradiction' };
  }
  if (order.status === target) return { action: 'skip', reason: 'already_applied' };
  const transition = findTransition({ from: order.status, to: target, actor: 'SYSTEM', paymentMethod: order.paymentMethod });
  return transition ? { action: 'transition', transition } : { action: 'skip', reason: 'contradiction' };
}
