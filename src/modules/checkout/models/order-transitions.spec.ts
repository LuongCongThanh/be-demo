import { describe, expect, it } from 'vitest';
import {
  STAFF_ACTION_TARGETS,
  findTransition,
  returnWindowClosedFor,
  staffActionsFor,
  type OrderActor,
} from '#src/modules/checkout/models/order-transitions.js';
import { OrderStatus, PaymentMethod } from '#src/modules/checkout/models/checkout.model.js';

describe('order transitions — customer cancel (business/05 §3)', () => {
  it.each([OrderStatus.PLACED, OrderStatus.CONFIRMED])('T7: a Customer cancels a COD order in %s [TC-ORD-004]', (from) => {
    expect(findTransition({ from, to: OrderStatus.CANCELLED, actor: 'BUYER', paymentMethod: PaymentMethod.COD })).toEqual({
      id: 'T7',
      from,
      to: OrderStatus.CANCELLED,
    });
  });

  it.each([
    OrderStatus.PACKING,
    OrderStatus.SHIPPING,
    OrderStatus.DELIVERED,
    OrderStatus.COMPLETED,
    OrderStatus.CANCELLED,
    OrderStatus.RETURNED_TO_SENDER,
    OrderStatus.PENDING_PAYMENT,
  ])('US-403 AC2: a Customer cannot cancel a COD order in %s [TC-ORD-004]', (from) => {
    expect(findTransition({ from, to: OrderStatus.CANCELLED, actor: 'BUYER', paymentMethod: PaymentMethod.COD })).toBeNull();
  });

  it('online cancellation (T5, T7 with refund) is not in this table yet: Ticket 106', () => {
    expect(findTransition({ from: OrderStatus.PLACED, to: OrderStatus.CANCELLED, actor: 'BUYER', paymentMethod: PaymentMethod.ONLINE })).toBeNull();
  });
});

describe('order transitions — Staff on COD orders (business/05 §3, Ticket 53)', () => {
  it.each([
    ['T6', OrderStatus.PLACED, OrderStatus.CONFIRMED],
    ['T8', OrderStatus.CONFIRMED, OrderStatus.PACKING],
    ['T7', OrderStatus.PLACED, OrderStatus.CANCELLED],
    ['T7', OrderStatus.CONFIRMED, OrderStatus.CANCELLED],
    ['T9', OrderStatus.PACKING, OrderStatus.CANCELLED],
  ])('T6, T7, T8, T9: Staff moves a COD order with %s from %s to %s [TC-SORD-003]', (id, from, to) => {
    expect(findTransition({ from, to, actor: 'STAFF', paymentMethod: PaymentMethod.COD })).toEqual({ id, from, to });
  });

  it.each([
    [OrderStatus.CONFIRMED, OrderStatus.CONFIRMED],
    [OrderStatus.PLACED, OrderStatus.PACKING],
    [OrderStatus.PACKING, OrderStatus.CONFIRMED],
    [OrderStatus.DELIVERED, OrderStatus.CANCELLED],
    [OrderStatus.CANCELLED, OrderStatus.CONFIRMED],
    [OrderStatus.PENDING_PAYMENT, OrderStatus.CONFIRMED],
  ])('T6, T8, T9: Staff cannot move a COD order from %s to %s [TC-SORD-003]', (from, to) => {
    expect(findTransition({ from, to, actor: 'STAFF', paymentMethod: PaymentMethod.COD })).toBeNull();
  });

  it('T6, T7: Staff transitions on online orders wait for Ticket 29 and 106 [TC-SORD-003]', () => {
    for (const to of [OrderStatus.CONFIRMED, OrderStatus.CANCELLED]) {
      expect(findTransition({ from: OrderStatus.PLACED, to, actor: 'STAFF', paymentMethod: PaymentMethod.ONLINE })).toBeNull();
    }
  });

  it('T9: a Customer still cannot cancel a PACKING order [TC-SORD-003]', () => {
    expect(findTransition({ from: OrderStatus.PACKING, to: OrderStatus.CANCELLED, actor: 'BUYER', paymentMethod: PaymentMethod.COD })).toBeNull();
  });
});

describe('staffActionsFor — allowedActions of the back-office detail', () => {
  it.each([
    [OrderStatus.PLACED, PaymentMethod.COD, ['CONFIRM', 'CANCEL']],
    [OrderStatus.CONFIRMED, PaymentMethod.COD, ['START_PACKING', 'CANCEL']],
    [OrderStatus.PACKING, PaymentMethod.COD, ['CANCEL']],
    [OrderStatus.SHIPPING, PaymentMethod.COD, []],
    [OrderStatus.CANCELLED, PaymentMethod.COD, []],
    [OrderStatus.PLACED, PaymentMethod.ONLINE, []],
  ])('US-602, US-604: an order in %s paid by %s offers %j to Staff [TC-SORD-002]', (status, paymentMethod, actions) => {
    expect(staffActionsFor(status, paymentMethod, false)).toEqual(actions);
  });

  it('T14, US-609 AC4: only an open shipment exception lets Staff cancel a SHIPPING COD order [TC-SOPS-006]', () => {
    expect(staffActionsFor(OrderStatus.SHIPPING, PaymentMethod.COD, true)).toEqual(['CANCEL']);
    expect(staffActionsFor(OrderStatus.SHIPPING, PaymentMethod.ONLINE, true)).toEqual([]);
    expect(staffActionsFor(OrderStatus.DELIVERED, PaymentMethod.COD, true)).toEqual([]);
  });

  it('every action leads to the status of its transition', () => {
    expect(STAFF_ACTION_TARGETS).toEqual({ CONFIRM: OrderStatus.CONFIRMED, START_PACKING: OrderStatus.PACKING, CANCEL: OrderStatus.CANCELLED });
  });
});

describe('order transitions — hand-over to GHN (business/05 §3)', () => {
  it.each([PaymentMethod.COD, PaymentMethod.ONLINE])('T10: the system ships a PACKING %s order once GHN created the shipment', (paymentMethod) => {
    expect(findTransition({ from: OrderStatus.PACKING, to: OrderStatus.SHIPPING, actor: 'SYSTEM', paymentMethod })).toEqual({
      id: 'T10',
      from: OrderStatus.PACKING,
      to: OrderStatus.SHIPPING,
    });
  });

  it.each(['STAFF', 'BUYER'] as const)('T10: %s cannot move an order to SHIPPING by hand', (actor) => {
    expect(findTransition({ from: OrderStatus.PACKING, to: OrderStatus.SHIPPING, actor, paymentMethod: PaymentMethod.COD })).toBeNull();
  });

  it.each([OrderStatus.CONFIRMED, OrderStatus.CANCELLED, OrderStatus.SHIPPING])('T10: an order in %s is not shipped', (from) => {
    expect(findTransition({ from, to: OrderStatus.SHIPPING, actor: 'SYSTEM', paymentMethod: PaymentMethod.COD })).toBeNull();
  });
});

describe('order transitions — GHN delivery outcome (business/05 §3, Ticket 128)', () => {
  it.each([PaymentMethod.COD, PaymentMethod.ONLINE])(
    'T11, T12: the system closes a SHIPPING %s order as delivered or returned to sender',
    (paymentMethod) => {
      expect(findTransition({ from: OrderStatus.SHIPPING, to: OrderStatus.DELIVERED, actor: 'SYSTEM', paymentMethod })).toEqual({
        id: 'T11',
        from: OrderStatus.SHIPPING,
        to: OrderStatus.DELIVERED,
      });
      expect(findTransition({ from: OrderStatus.SHIPPING, to: OrderStatus.RETURNED_TO_SENDER, actor: 'SYSTEM', paymentMethod })).toEqual({
        id: 'T12',
        from: OrderStatus.SHIPPING,
        to: OrderStatus.RETURNED_TO_SENDER,
      });
    },
  );

  it.each([OrderStatus.PACKING, OrderStatus.DELIVERED, OrderStatus.RETURNED_TO_SENDER, OrderStatus.CANCELLED])(
    'T11, T12: an order in %s cannot become delivered or returned to sender',
    (from) => {
      for (const to of [OrderStatus.DELIVERED, OrderStatus.RETURNED_TO_SENDER]) {
        expect(findTransition({ from, to, actor: 'SYSTEM', paymentMethod: PaymentMethod.COD })).toBeNull();
      }
    },
  );

  it.each(['STAFF', 'BUYER'] as const)('T11, T12: %s cannot record a GHN outcome by hand', (actor) => {
    expect(findTransition({ from: OrderStatus.SHIPPING, to: OrderStatus.DELIVERED, actor, paymentMethod: PaymentMethod.COD })).toBeNull();
    expect(findTransition({ from: OrderStatus.SHIPPING, to: OrderStatus.RETURNED_TO_SENDER, actor, paymentMethod: PaymentMethod.COD })).toBeNull();
  });
});

describe('order transitions — completion and shipment incident (business/05 §3, Ticket 33)', () => {
  it.each([PaymentMethod.COD, PaymentMethod.ONLINE])('T13: the system completes a DELIVERED %s order [TC-SOPS-010]', (paymentMethod) => {
    expect(findTransition({ from: OrderStatus.DELIVERED, to: OrderStatus.COMPLETED, actor: 'SYSTEM', paymentMethod })?.id).toBe('T13');
  });

  it('T13: the return window closes exactly 7 × 24 hours after delivery [TC-SOPS-010]', () => {
    expect(returnWindowClosedFor(new Date('2027-01-08T10:00:00.000Z'))).toEqual(new Date('2027-01-01T10:00:00.000Z'));
  });

  it('T14: only Staff cancels a SHIPPING order, and only a COD one until Ticket 106 [TC-SOPS-006]', () => {
    const cancel = (actor: OrderActor, paymentMethod: PaymentMethod) =>
      findTransition({ from: OrderStatus.SHIPPING, to: OrderStatus.CANCELLED, actor, paymentMethod });
    expect(cancel('STAFF', PaymentMethod.COD)).toEqual({ id: 'T14', from: OrderStatus.SHIPPING, to: OrderStatus.CANCELLED });
    expect([cancel('BUYER', PaymentMethod.COD), cancel('SYSTEM', PaymentMethod.COD), cancel('STAFF', PaymentMethod.ONLINE)]).toEqual([
      null,
      null,
      null,
    ]);
  });

  /** business/05 §3, trừ T1, T2 (tạo đơn) và T3–T5 (thanh toán online, Ticket 29 và 106). */
  const LIFECYCLE = new Set([
    'PLACED>CONFIRMED',
    'PLACED>CANCELLED',
    'CONFIRMED>PACKING',
    'CONFIRMED>CANCELLED',
    'PACKING>SHIPPING',
    'PACKING>CANCELLED',
    'SHIPPING>DELIVERED',
    'SHIPPING>RETURNED_TO_SENDER',
    'SHIPPING>CANCELLED',
    'DELIVERED>COMPLETED',
  ]);
  const STATUSES = Object.values(OrderStatus);

  it.each(STATUSES.flatMap((from) => STATUSES.map((to) => [from, to] as const)))(
    'Bảng T1–T14: a COD order goes from %s to %s only when the table of business/05 has the pair',
    (from, to) => {
      const actors: OrderActor[] = ['BUYER', 'STAFF', 'SYSTEM'];
      const allowed = actors.some((actor) => findTransition({ from, to, actor, paymentMethod: PaymentMethod.COD }) !== null);
      expect(allowed).toBe(LIFECYCLE.has(`${from}>${to}`));
    },
  );
});
