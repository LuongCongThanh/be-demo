import { OrderStatus, PaymentMethod } from '#src/modules/checkout/models/checkout.model.js';

/** Cùng giá trị với enum Prisma `OrderActorType`. */
export type OrderActor = 'BUYER' | 'STAFF' | 'SYSTEM';

export interface OrderTransition {
  id: string;
  from: OrderStatus;
  to: OrderStatus;
}

interface TransitionRule extends OrderTransition {
  actors: readonly OrderActor[];
  paymentMethods: readonly PaymentMethod[];
}

/**
 * Bảng chuyển trạng thái duy nhất của Đơn hàng (ordering.md §3, business/05 §3). Cặp không có trong bảng bị từ chối.
 * Hiện chỉ có T7 của Khách hàng với đơn COD (Ticket 30); T5 và huỷ online thêm ở Ticket 106, chuyển của Staff ở Ticket 53.
 */
const TRANSITIONS: readonly TransitionRule[] = [
  { id: 'T7', from: OrderStatus.PLACED, to: OrderStatus.CANCELLED, actors: ['BUYER'], paymentMethods: [PaymentMethod.COD] },
  { id: 'T7', from: OrderStatus.CONFIRMED, to: OrderStatus.CANCELLED, actors: ['BUYER'], paymentMethods: [PaymentMethod.COD] },
];

export function findTransition(request: {
  from: OrderStatus;
  to: OrderStatus;
  actor: OrderActor;
  paymentMethod: PaymentMethod;
}): OrderTransition | null {
  const rule = TRANSITIONS.find(
    (candidate) =>
      candidate.from === request.from &&
      candidate.to === request.to &&
      candidate.actors.includes(request.actor) &&
      candidate.paymentMethods.includes(request.paymentMethod),
  );
  return rule ? { id: rule.id, from: rule.from, to: rule.to } : null;
}
