import { describe, expect, it } from 'vitest';
import { findTransition } from '#src/modules/checkout/models/order-transitions.js';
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

  it('Staff cancellation is not in this table yet: Ticket 53', () => {
    expect(findTransition({ from: OrderStatus.PLACED, to: OrderStatus.CANCELLED, actor: 'STAFF', paymentMethod: PaymentMethod.COD })).toBeNull();
  });
});
