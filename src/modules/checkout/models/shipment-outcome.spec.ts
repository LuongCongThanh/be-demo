import { describe, expect, it } from 'vitest';
import { OrderStatus, PaymentMethod } from '#src/modules/checkout/models/checkout.model.js';
import { decideShipmentOutcome } from '#src/modules/checkout/models/shipment-outcome.js';

const order = (status: OrderStatus) => ({ status, paymentMethod: PaymentMethod.COD });
const EARLY = [OrderStatus.PENDING_PAYMENT, OrderStatus.PLACED, OrderStatus.CONFIRMED, OrderStatus.PACKING];

describe('decideShipmentOutcome (04-data-flows §9.3)', () => {
  it('T11: delivered moves a SHIPPING order to DELIVERED', () => {
    expect(decideShipmentOutcome(order(OrderStatus.SHIPPING), 'delivered')).toEqual({
      action: 'transition',
      transition: { id: 'T11', from: OrderStatus.SHIPPING, to: OrderStatus.DELIVERED },
    });
  });

  it('T12: a return moves a SHIPPING order to RETURNED_TO_SENDER', () => {
    expect(decideShipmentOutcome(order(OrderStatus.SHIPPING), 'returned')).toEqual({
      action: 'transition',
      transition: { id: 'T12', from: OrderStatus.SHIPPING, to: OrderStatus.RETURNED_TO_SENDER },
    });
  });

  it.each(['incident', 'cancelled'] as const)('BR-SHP-08: %s flags a SHIPPING order and leaves it SHIPPING for T14', (outcome) => {
    expect(decideShipmentOutcome(order(OrderStatus.SHIPPING), outcome)).toEqual({ action: 'flag' });
  });

  it('BR-SHP-08: an incident on an order cancelled while GHN created its shipment is flagged too', () => {
    expect(decideShipmentOutcome(order(OrderStatus.CANCELLED), 'incident')).toEqual({ action: 'flag' });
  });

  it('T14: GHN confirming the cancellation of an already cancelled order raises no new flag', () => {
    expect(decideShipmentOutcome(order(OrderStatus.CANCELLED), 'cancelled')).toEqual({ action: 'skip', reason: 'already_applied' });
  });

  it.each(EARLY.flatMap((status) => (['delivered', 'returned', 'incident', 'cancelled'] as const).map((outcome) => [status, outcome] as const)))(
    'BR-SHP-06: an event for an order still in %s (%s) arrived before T10 and waits',
    (status, outcome) => {
      expect(decideShipmentOutcome(order(status), outcome)).toEqual({ action: 'wait' });
    },
  );

  it.each([
    [OrderStatus.DELIVERED, 'delivered'],
    [OrderStatus.RETURNED_TO_SENDER, 'returned'],
  ] as const)('T11, T12: a repeat of the outcome an order in %s already has changes nothing', (status, outcome) => {
    expect(decideShipmentOutcome(order(status), outcome)).toEqual({ action: 'skip', reason: 'already_applied' });
  });

  it.each([
    [OrderStatus.RETURNED_TO_SENDER, 'delivered'],
    [OrderStatus.CANCELLED, 'delivered'],
    [OrderStatus.COMPLETED, 'delivered'],
    [OrderStatus.DELIVERED, 'returned'],
    [OrderStatus.CANCELLED, 'returned'],
    [OrderStatus.DELIVERED, 'incident'],
    [OrderStatus.RETURNED_TO_SENDER, 'cancelled'],
  ] as const)('BR-SHP-06: an order already final in %s contradicts %s and is skipped', (status, outcome) => {
    expect(decideShipmentOutcome(order(status), outcome)).toEqual({ action: 'skip', reason: 'contradiction' });
  });
});
