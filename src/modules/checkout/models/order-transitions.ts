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

/** T14: huỷ đơn đang giao, chỉ khi đơn có Cờ `SHIPMENT_EXCEPTION` chưa gỡ (business/05 §4.7). */
export const SHIPMENT_INCIDENT_CANCEL = 'T14';

/** Hạn Đổi trả: đủ 7 × 24 giờ từ `delivered_at` thì đơn Hoàn tất (T13, BR-RET-01). */
const RETURN_WINDOW_MS = 7 * 24 * 60 * 60_000;

/** Đơn giao không sau mốc này đã hết hạn Đổi trả lúc `now`. */
export function returnWindowClosedFor(now: Date): Date {
  return new Date(now.getTime() - RETURN_WINDOW_MS);
}

/**
 * Bảng chuyển trạng thái duy nhất của Đơn hàng (ordering.md §3, business/05 §3). Cặp không có trong bảng bị từ chối.
 * Hiện có T7 của Khách hàng (Ticket 30) và T6–T9 của Quản lý shop (Ticket 53), chỉ với đơn COD; T5 và huỷ online thêm
 * ở Ticket 106, chuyển online khác của Staff ở Ticket 29. T10 do hệ thống chuyển khi GHN đã tạo Vận đơn (Ticket 32); T11,
 * T12 khi GHN báo đã giao hoặc hoàn về người gửi (Ticket 128); T13 khi hết hạn Đổi trả (Ticket 33). T14 còn đòi Vận đơn gặp sự cố: `ShipmentIncidentService` kiểm.
 * Actor `STAFF` gồm cả Admin.
 */
const TRANSITIONS: readonly TransitionRule[] = [
  { id: 'T6', from: OrderStatus.PLACED, to: OrderStatus.CONFIRMED, actors: ['STAFF'], paymentMethods: [PaymentMethod.COD] },
  { id: 'T7', from: OrderStatus.PLACED, to: OrderStatus.CANCELLED, actors: ['BUYER', 'STAFF'], paymentMethods: [PaymentMethod.COD] },
  { id: 'T7', from: OrderStatus.CONFIRMED, to: OrderStatus.CANCELLED, actors: ['BUYER', 'STAFF'], paymentMethods: [PaymentMethod.COD] },
  { id: 'T8', from: OrderStatus.CONFIRMED, to: OrderStatus.PACKING, actors: ['STAFF'], paymentMethods: [PaymentMethod.COD] },
  { id: 'T9', from: OrderStatus.PACKING, to: OrderStatus.CANCELLED, actors: ['STAFF'], paymentMethods: [PaymentMethod.COD] },
  { id: 'T10', from: OrderStatus.PACKING, to: OrderStatus.SHIPPING, actors: ['SYSTEM'], paymentMethods: [PaymentMethod.COD, PaymentMethod.ONLINE] },
  { id: 'T11', from: OrderStatus.SHIPPING, to: OrderStatus.DELIVERED, actors: ['SYSTEM'], paymentMethods: [PaymentMethod.COD, PaymentMethod.ONLINE] },
  {
    id: 'T12',
    from: OrderStatus.SHIPPING,
    to: OrderStatus.RETURNED_TO_SENDER,
    actors: ['SYSTEM'],
    paymentMethods: [PaymentMethod.COD, PaymentMethod.ONLINE],
  },
  {
    id: 'T13',
    from: OrderStatus.DELIVERED,
    to: OrderStatus.COMPLETED,
    actors: ['SYSTEM'],
    paymentMethods: [PaymentMethod.COD, PaymentMethod.ONLINE],
  },
  { id: SHIPMENT_INCIDENT_CANCEL, from: OrderStatus.SHIPPING, to: OrderStatus.CANCELLED, actors: ['STAFF'], paymentMethods: [PaymentMethod.COD] },
];

/** Thao tác của Quản lý shop trên back-office, theo thứ tự hiển thị; mỗi thao tác dẫn tới một trạng thái. */
export type StaffOrderAction = 'CONFIRM' | 'START_PACKING' | 'CANCEL';

export const STAFF_ACTION_TARGETS: Readonly<Record<StaffOrderAction, OrderStatus>> = {
  CONFIRM: OrderStatus.CONFIRMED,
  START_PACKING: OrderStatus.PACKING,
  CANCEL: OrderStatus.CANCELLED,
};

/** `allowedActions[]` của chi tiết đơn: thao tác có chuyển STAFF hợp lệ từ trạng thái hiện tại; T14 cần Cờ sự cố còn mở. */
export function staffActionsFor(status: OrderStatus, paymentMethod: PaymentMethod, hasShipmentException: boolean): StaffOrderAction[] {
  return (Object.keys(STAFF_ACTION_TARGETS) as StaffOrderAction[]).filter((action) => {
    const transition = findTransition({ from: status, to: STAFF_ACTION_TARGETS[action], actor: 'STAFF', paymentMethod });
    return transition !== null && (transition.id !== SHIPMENT_INCIDENT_CANCEL || hasShipmentException);
  });
}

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

/** T10 từ trạng thái hiện tại của đơn, `null` khi đơn không còn `PACKING`. */
export function t10From(order: { status: OrderStatus; paymentMethod: PaymentMethod }): OrderTransition | null {
  return findTransition({ from: order.status, to: OrderStatus.SHIPPING, actor: 'SYSTEM', paymentMethod: order.paymentMethod });
}
