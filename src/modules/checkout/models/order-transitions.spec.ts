import { describe, expect, it } from 'vitest';
import { STAFF_ACTION_TARGETS, findTransition, staffActionsFor } from '#src/modules/checkout/models/order-transitions.js';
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
    [OrderStatus.SHIPPING, OrderStatus.CANCELLED],
    [OrderStatus.CANCELLED, OrderStatus.CONFIRMED],
    [OrderStatus.PENDING_PAYMENT, OrderStatus.CONFIRMED],
  ])('T6, T8, T9: Staff cannot move a COD order from %s to %s [TC-SORD-003]', (from, to) => {
    expect(findTransition({ from, to, actor: 'STAFF', paymentMethod: PaymentMethod.COD })).toBeNull();
  });

  it('T6, T7: Staff transitions on online orders wait for Ticket 29 and 33 [TC-SORD-003]', () => {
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
    expect(staffActionsFor(status, paymentMethod)).toEqual(actions);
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
