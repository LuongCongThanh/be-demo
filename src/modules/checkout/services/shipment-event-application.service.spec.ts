import { beforeEach, describe, expect, it } from 'vitest';
import type { Paginated } from '#src/common/pagination/paginate.js';
import { TransactionRunner } from '#src/infrastructure/database/transaction-runner.port.js';
import { RecurringJobRegistry } from '#src/infrastructure/queue/recurring-job-registry.service.js';
import type { DueShipmentEvent, FulfillmentService } from '#src/modules/fulfillment/services/fulfillment.service.js';
import type { PaymentService } from '#src/modules/payment/services/payment.service.js';
import { ShipmentEventApplicationService } from '#src/modules/checkout/services/shipment-event-application.service.js';
import { AdminOrderRepository } from '#src/modules/checkout/services/contracts/admin-order.repository.js';
import { OrderFlagRepository } from '#src/modules/checkout/services/contracts/order-flag.repository.js';
import type { AdminOrderRecord, AdminOrderSummary, OrderShipmentSource } from '#src/modules/checkout/models/admin-order.model.js';
import type { LockedOrder, NewOrderStatusChange } from '#src/modules/checkout/models/buyer-order.model.js';
import type { NewOrderFlag, OrderFlagType } from '#src/modules/checkout/models/order-flag.model.js';
import type { OrderStatus, PaymentMethod } from '#src/modules/checkout/models/checkout.model.js';

const NOW = new Date('2026-12-24T05:00:00.000Z');
/** Lúc GHN báo, trước lúc worker áp dụng (`NOW`): T11 ghi mốc này làm `delivered_at`. */
const GHN_TIME = new Date('2026-12-24T03:30:00.000Z');

class FakeOrders extends AdminOrderRepository {
  order: LockedOrder & { deliveredAt: Date | null } = { id: 'order-1', status: 'SHIPPING', paymentMethod: 'COD', deliveredAt: null };
  changes: NewOrderStatusChange[] = [];

  findPage(): Promise<Paginated<AdminOrderSummary>> {
    throw new Error('not used');
  }
  findById(): Promise<AdminOrderRecord | null> {
    throw new Error('not used');
  }
  findShipmentSource(): Promise<OrderShipmentSource | null> {
    throw new Error('not used');
  }
  countOtherReturnedToSender(): Promise<number> {
    throw new Error('not used');
  }
  async lockById(orderId: string): Promise<LockedOrder | null> {
    return this.order.id === orderId ? { id: orderId, status: this.order.status, paymentMethod: this.order.paymentMethod } : null;
  }
  async updateStatusIf(orderId: string, from: OrderStatus, to: OrderStatus, changes?: { deliveredAt?: Date }): Promise<boolean> {
    if (this.order.id !== orderId || this.order.status !== from) return false;
    this.order = { ...this.order, status: to, deliveredAt: changes?.deliveredAt ?? this.order.deliveredAt };
    return true;
  }
  async addStatusChange(change: NewOrderStatusChange): Promise<void> {
    this.changes.push(change);
  }
}

class FakeFlags extends OrderFlagRepository {
  flags: NewOrderFlag[] = [];
  async add(flag: NewOrderFlag): Promise<void> {
    this.flags.push(flag);
  }
  async hasOpen(orderId: string, type: OrderFlagType): Promise<boolean> {
    return this.flags.some((flag) => flag.orderId === orderId && flag.type === type);
  }
  countOpenByWard(): Promise<Map<string, number>> {
    throw new Error('not used');
  }
}

class InlineTransactionRunner extends TransactionRunner {
  run<T>(work: () => Promise<T>): Promise<T> {
    return work();
  }
}

/** FulfillmentService chỉ với phần sự kiện: giữ sự kiện chờ, sự kiện đã áp dụng và lượt thử. */
class FakeFulfillmentEvents {
  pending: DueShipmentEvent[] = [];
  settled: string[] = [];
  retried: string[] = [];
  nextAttempt: Date | null = new Date(NOW.getTime() + 60_000);

  async findDueShipmentEvents(): Promise<DueShipmentEvent[]> {
    return this.pending.filter((event) => !this.settled.includes(event.id));
  }
  async settleShipmentEvent(eventId: string): Promise<boolean> {
    if (this.settled.includes(eventId)) return false;
    this.settled.push(eventId);
    return true;
  }
  async retryShipmentEventLater(event: DueShipmentEvent): Promise<Date | null> {
    this.retried.push(event.id);
    return this.nextAttempt;
  }
}

function setup(paymentMethod: PaymentMethod = 'COD') {
  const orders = new FakeOrders();
  orders.order.paymentMethod = paymentMethod;
  const flags = new FakeFlags();
  const fulfillment = new FakeFulfillmentEvents();
  const calls: string[] = [];
  const payments = {
    markCodCollected: async (orderId: string) => (calls.push(`cod:collected:${orderId}`), true),
    cancelCodReceivable: async (orderId: string) => (calls.push(`cod:cancelled:${orderId}`), true),
  };
  const recurring = new RecurringJobRegistry();
  const service = new ShipmentEventApplicationService(
    recurring,
    orders,
    flags,
    fulfillment as unknown as FulfillmentService,
    payments as unknown as PaymentService,
    new InlineTransactionRunner(),
  );
  const event = (id: string, outcome: DueShipmentEvent['outcome'], ghnStatus: string = outcome): DueShipmentEvent => ({
    id,
    orderId: 'order-1',
    ghnStatus,
    outcome,
    occurredAt: GHN_TIME,
    attempts: 0,
    receivedAt: NOW,
  });
  return { service, orders, flags, fulfillment, calls, recurring, event };
}

describe('ShipmentEventApplicationService', () => {
  let ctx: ReturnType<typeof setup>;

  beforeEach(() => {
    ctx = setup();
  });

  it('BR-SHP-06: registers a job that applies due GHN events every minute in the worker', () => {
    ctx.service.onModuleInit();

    expect(ctx.recurring.list().map(({ name, everyMs }) => [name, everyMs])).toEqual([['checkout.apply-shipment-events', 60_000]]);
  });

  it('T11: delivered moves a COD order to DELIVERED with delivered_at at the GHN time, records the COD collected and settles the event', async () => {
    ctx.fulfillment.pending = [ctx.event('e1', 'delivered')];

    await ctx.service.applyDue();

    expect(ctx.orders.order).toMatchObject({ status: 'DELIVERED', deliveredAt: GHN_TIME });
    expect(ctx.orders.changes).toEqual([
      { orderId: 'order-1', fromStatus: 'SHIPPING', toStatus: 'DELIVERED', transition: 'T11', actorType: 'SYSTEM', actorUserId: null, reason: null },
    ]);
    expect(ctx.calls).toEqual(['cod:collected:order-1']);
    expect(ctx.fulfillment.settled).toEqual(['e1']);
  });

  it('T12: a return moves a COD order to RETURNED_TO_SENDER and cancels the COD receivable; a later return changes nothing', async () => {
    ctx.fulfillment.pending = [ctx.event('e1', 'returned', 'return'), ctx.event('e2', 'returned', 'returned')];

    await ctx.service.applyDue();

    expect(ctx.orders.order).toMatchObject({ status: 'RETURNED_TO_SENDER', deliveredAt: null });
    expect(ctx.orders.changes.map((change) => change.transition)).toEqual(['T12']);
    expect(ctx.calls).toEqual(['cod:cancelled:order-1']);
    expect(ctx.fulfillment.settled).toEqual(['e1', 'e2']);
  });

  it('T11, T12: an online order changes status without touching COD receivables (refund is Ticket 106)', async () => {
    ctx = setup('ONLINE');
    ctx.fulfillment.pending = [ctx.event('e1', 'delivered')];

    await ctx.service.applyDue();

    expect(ctx.orders.order.status).toBe('DELIVERED');
    expect(ctx.calls).toEqual([]);
  });

  it('BR-SHP-08: lost and a GHN cancellation flag the order once and leave it SHIPPING', async () => {
    ctx.fulfillment.pending = [ctx.event('e1', 'incident', 'lost'), ctx.event('e2', 'cancelled', 'cancel')];

    await ctx.service.applyDue();

    expect(ctx.orders.order.status).toBe('SHIPPING');
    expect(ctx.flags.flags).toEqual([{ orderId: 'order-1', type: 'SHIPMENT_EXCEPTION', details: { ghnStatus: 'lost' } }]);
    expect(ctx.fulfillment.settled).toEqual(['e1', 'e2']);
  });

  it('BR-SHP-06: an event for an order not yet SHIPPING is retried later, not settled', async () => {
    ctx.orders.order.status = 'PACKING';
    ctx.fulfillment.pending = [ctx.event('e1', 'delivered')];

    await ctx.service.applyDue();

    expect(ctx.orders.order.status).toBe('PACKING');
    expect(ctx.fulfillment.settled).toEqual([]);
    expect(ctx.fulfillment.retried).toEqual(['e1']);
  });

  it('BR-SHP-06: an event contradicting a final status is settled without changing the order', async () => {
    ctx.orders.order.status = 'RETURNED_TO_SENDER';
    ctx.fulfillment.pending = [ctx.event('e1', 'delivered')];

    await ctx.service.applyDue();

    expect(ctx.orders.order.status).toBe('RETURNED_TO_SENDER');
    expect(ctx.orders.changes).toEqual([]);
    expect(ctx.calls).toEqual([]);
    expect(ctx.fulfillment.settled).toEqual(['e1']);
  });

  it('BR-SHP-06: a failing event is retried later and does not stop the next one', async () => {
    const failing = { ...ctx.event('e1', 'delivered'), orderId: 'missing-order' };
    ctx.fulfillment.pending = [failing, ctx.event('e2', 'delivered')];

    await ctx.service.applyDue();

    expect(ctx.fulfillment.retried).toEqual(['e1']);
    expect(ctx.fulfillment.settled).toEqual(['e2']);
  });

  it('BR-SHP-06: an event already settled by another run is not applied twice', async () => {
    ctx.fulfillment.pending = [ctx.event('e1', 'delivered')];
    ctx.fulfillment.settled = [];
    const settle = ctx.fulfillment.settleShipmentEvent.bind(ctx.fulfillment);
    ctx.fulfillment.settleShipmentEvent = async (eventId: string) => (await settle(eventId), false);

    await ctx.service.applyDue();

    expect(ctx.orders.order.status).toBe('SHIPPING');
    expect(ctx.calls).toEqual([]);
  });
});
