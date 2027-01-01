import { describe, expect, it } from 'vitest';
import { ConflictError, InvalidInputError, NotFoundError } from '#src/common/errors/business-errors.js';
import type { Paginated } from '#src/common/pagination/paginate.js';
import { AuditLog, type AuditEntry } from '#src/infrastructure/audit/audit-log.port.js';
import { TransactionRunner } from '#src/infrastructure/database/transaction-runner.port.js';
import type { InventoryService } from '#src/modules/inventory/services/inventory.service.js';
import type { VoucherService } from '#src/modules/voucher/services/voucher.service.js';
import type { PaymentService } from '#src/modules/payment/services/payment.service.js';
import type { FulfillmentService } from '#src/modules/fulfillment/services/fulfillment.service.js';
import type { AdminOrdersService } from '#src/modules/checkout/services/admin-orders.service.js';
import { FakeClock } from '#src/infrastructure/clock/testing/fake-clock.js';
import { Outbox, type OutboxEventInput } from '#src/infrastructure/outbox/outbox.port.js';
import { InMemoryOrderFlagRepository } from '#src/modules/checkout/testing/in-memory-order-flag.repository.js';
import { ShipmentIncidentService } from '#src/modules/checkout/services/shipment-incident.service.js';
import { StaffOrderTransitionsService } from '#src/modules/checkout/services/staff-order-transitions.service.js';
import { AdminOrderRepository } from '#src/modules/checkout/services/contracts/admin-order.repository.js';
import type { AdminOrderDetail, AdminOrderRecord, AdminOrderSummary } from '#src/modules/checkout/models/admin-order.model.js';
import type { LockedOrder, NewOrderStatusChange, OrderStatusEffects } from '#src/modules/checkout/models/buyer-order.model.js';

const STAFF = 'staff-1';
const NOW = new Date('2027-01-01T03:00:00.000Z');

class FakeAdminOrders extends AdminOrderRepository {
  orders = new Map<string, LockedOrder>();
  changes: NewOrderStatusChange[] = [];
  /** `true` mô phỏng request đồng thời đã đổi trạng thái giữa lúc khoá và lúc ghi. */
  concurrentWinner = false;

  findPage(): Promise<Paginated<AdminOrderSummary>> {
    throw new Error('not used');
  }
  findById(): Promise<AdminOrderRecord | null> {
    throw new Error('not used');
  }
  countOtherReturnedToSender(): Promise<number> {
    throw new Error('not used');
  }
  findShipmentSource(): Promise<null> {
    throw new Error('not used');
  }
  async lockById(orderId: string): Promise<LockedOrder | null> {
    return this.orders.get(orderId) ?? null;
  }
  effects: (OrderStatusEffects | undefined)[] = [];
  async updateStatusIf(orderId: string, from: LockedOrder['status'], to: LockedOrder['status'], effects?: OrderStatusEffects): Promise<boolean> {
    const order = this.orders.get(orderId);
    if (this.concurrentWinner || !order || order.status !== from) return false;
    this.orders.set(orderId, { ...order, status: to });
    this.effects.push(effects);
    return true;
  }
  async addStatusChange(change: NewOrderStatusChange): Promise<void> {
    this.changes.push(change);
  }
  findDeliveredBy(): Promise<string[]> {
    throw new Error('not used');
  }
}

class RecordingOutbox extends Outbox {
  events: OutboxEventInput[] = [];
  async publish(event: OutboxEventInput): Promise<string> {
    this.events.push(event);
    return 'event-1';
  }
}

class FakeAudit extends AuditLog {
  entries: AuditEntry[] = [];
  async record(entry: AuditEntry): Promise<void> {
    this.entries.push(entry);
  }
}

class InlineTransactionRunner extends TransactionRunner {
  run<T>(work: () => Promise<T>): Promise<T> {
    return work();
  }
}

function setup() {
  const orders = new FakeAdminOrders();
  const audit = new FakeAudit();
  const calls: string[] = [];
  const inventory = { returnAwaitingDispatch: async (id: string, actor: string | null) => void calls.push(`stock:${id}:${actor}`) };
  const vouchers = { releaseUsage: async (id: string) => void calls.push(`voucher:${id}`) };
  const codCancels: string[] = [];
  const payments = {
    cancelCodReceivable: async (id: string) => {
      codCancels.push(id);
      return true;
    },
  };
  const reads = { get: async (id: string) => ({ id, status: orders.orders.get(id)?.status }) as AdminOrderDetail };
  const pendingShipments = new Set<string>();
  const reportedShipments = new Set<string>();
  const fulfillment = {
    hasPendingCreation: async (id: string) => pendingShipments.has(id),
    hasDeliveryResult: async (id: string) => reportedShipments.has(id),
  };
  const flags = new InMemoryOrderFlagRepository();
  const outbox = new RecordingOutbox();
  const service = new StaffOrderTransitionsService(
    orders,
    inventory as unknown as InventoryService,
    vouchers as unknown as VoucherService,
    payments as unknown as PaymentService,
    audit,
    new InlineTransactionRunner(),
    reads as unknown as AdminOrdersService,
    fulfillment as unknown as FulfillmentService,
    new ShipmentIncidentService(flags, fulfillment as unknown as FulfillmentService, outbox, new FakeClock(NOW)),
  );
  return { orders, audit, calls, codCancels, service, pendingShipments, reportedShipments, flags, outbox };
}

describe('StaffOrderTransitionsService', () => {
  it('T6, US-602 AC1: confirms a PLACED COD order and records history and audit without touching stock [TC-SORD-007]', async () => {
    const { orders, audit, calls, service } = setup();
    orders.orders.set('o1', { id: 'o1', status: 'PLACED', paymentMethod: 'COD' });

    const detail = await service.change('o1', 'CONFIRM', { actorUserId: STAFF });

    expect(detail.status).toBe('CONFIRMED');
    expect(orders.changes).toEqual([
      { orderId: 'o1', fromStatus: 'PLACED', toStatus: 'CONFIRMED', transition: 'T6', actorType: 'STAFF', actorUserId: STAFF, reason: null },
    ]);
    expect(audit.entries).toEqual([
      {
        actorUserId: STAFF,
        action: 'order.confirm',
        entityType: 'order',
        entityId: 'o1',
        before: { status: 'PLACED' },
        after: { status: 'CONFIRMED' },
      },
    ]);
    expect(calls).toEqual([]);
  });

  it('T9, US-604 AC1: cancelling a PACKING COD order returns stock with the actor and the voucher use, with the reason [TC-SORD-006]', async () => {
    const { orders, audit, calls, service } = setup();
    orders.orders.set('o1', { id: 'o1', status: 'PACKING', paymentMethod: 'COD' });

    await service.change('o1', 'CANCEL', { actorUserId: STAFF, reason: 'Buyer asked' });

    expect(calls).toEqual([`stock:o1:${STAFF}`, 'voucher:o1']);
    expect(orders.changes[0]).toMatchObject({ transition: 'T9', toStatus: 'CANCELLED', reason: 'Buyer asked' });
    expect(audit.entries[0]).toMatchObject({
      action: 'order.cancel',
      before: { status: 'PACKING' },
      after: { status: 'CANCELLED' },
      reason: 'Buyer asked',
    });
  });

  it('T7, T9: a Staff cancel from PLACED, CONFIRMED or PACKING cancels the COD receivable of that order once', async () => {
    const { orders, codCancels, service } = setup();
    for (const status of ['PLACED', 'CONFIRMED', 'PACKING'] as const) orders.orders.set(status, { id: status, status, paymentMethod: 'COD' });

    for (const id of ['PLACED', 'CONFIRMED', 'PACKING']) await service.change(id, 'CANCEL', { actorUserId: STAFF, reason: 'r' });

    expect(codCancels).toEqual(['PLACED', 'CONFIRMED', 'PACKING']);
  });

  it('T6, T8: confirm and start-packing never touch the COD receivable; a cancel lost to a concurrent request neither', async () => {
    const { orders, codCancels, service } = setup();
    orders.orders.set('o1', { id: 'o1', status: 'PLACED', paymentMethod: 'COD' });
    orders.orders.set('o2', { id: 'o2', status: 'PLACED', paymentMethod: 'COD' });

    await service.change('o1', 'CONFIRM', { actorUserId: STAFF });
    await service.change('o1', 'START_PACKING', { actorUserId: STAFF });
    orders.concurrentWinner = true;
    await expect(service.change('o2', 'CANCEL', { actorUserId: STAFF, reason: 'r' })).rejects.toBeInstanceOf(ConflictError);

    expect(codCancels).toEqual([]);
  });

  it('T8: a wrong status or an online order is 409 invalid_transition with no side effect [TC-SORD-003]', async () => {
    const { orders, audit, calls, service } = setup();
    orders.orders.set('placed', { id: 'placed', status: 'PLACED', paymentMethod: 'COD' });
    orders.orders.set('online', { id: 'online', status: 'PLACED', paymentMethod: 'ONLINE' });

    for (const [id, action] of [
      ['placed', 'START_PACKING'],
      ['online', 'CONFIRM'],
    ] as const) {
      const error = await service.change(id, action, { actorUserId: STAFF }).catch((e: unknown) => e);
      expect(error).toBeInstanceOf(ConflictError);
      expect((error as ConflictError).code).toBe('invalid_transition');
    }
    expect([orders.changes, audit.entries, calls]).toEqual([[], [], []]);
  });

  it('an unknown order is 404 Order not found [TC-SORD-003]', async () => {
    const { service } = setup();
    await expect(service.change('missing', 'CONFIRM', { actorUserId: STAFF })).rejects.toEqual(new NotFoundError('Order not found'));
  });

  it('BR-INV-07, BR-VCH-08: a status changed by a concurrent request makes this one 409 with no side effect [TC-SORD-008]', async () => {
    const { orders, audit, calls, service } = setup();
    orders.orders.set('o1', { id: 'o1', status: 'PLACED', paymentMethod: 'COD' });
    orders.concurrentWinner = true;

    await expect(service.change('o1', 'CANCEL', { actorUserId: STAFF, reason: 'x' })).rejects.toBeInstanceOf(ConflictError);
    expect([orders.changes, audit.entries, calls]).toEqual([[], [], []]);
  });

  it('US-602 AC2: a bulk confirm reports each order on its own and does not stop at a failing one [TC-SORD-004]', async () => {
    const { orders, service } = setup();
    orders.orders.set('a', { id: 'a', status: 'PLACED', paymentMethod: 'COD' });
    orders.orders.set('b', { id: 'b', status: 'CONFIRMED', paymentMethod: 'COD' });
    orders.orders.set('c', { id: 'c', status: 'PLACED', paymentMethod: 'COD' });

    const results = await service.changeMany(['a', 'b', 'missing', 'c'], 'CONFIRM', { actorUserId: STAFF });

    expect(results.map(({ orderId, ok }) => [orderId, ok])).toEqual([
      ['a', true],
      ['b', false],
      ['missing', false],
      ['c', true],
    ]);
    expect(results[0]).toEqual({ orderId: 'a', ok: true, status: 'CONFIRMED' });
    expect(results[1]).toMatchObject({ ok: false, error: expect.any(ConflictError) });
    expect(results[2]).toMatchObject({ ok: false, error: expect.any(NotFoundError) });
  });

  it('US-602 AC2: an error other than not found or invalid transition fails the whole bulk request [TC-SORD-004]', async () => {
    const { orders, service } = setup();
    orders.lockById = async () => {
      throw new InvalidInputError('unexpected');
    };

    await expect(service.changeMany(['a'], 'CONFIRM', { actorUserId: STAFF })).rejects.toBeInstanceOf(InvalidInputError);
  });
});

describe('StaffOrderTransitionsService — shipment being created (business/05 §4.5)', () => {
  it('T9: a PACKING order whose shipment GHN is still creating is not cancelled and nothing is returned', async () => {
    const { orders, audit, calls, codCancels, service, pendingShipments } = setup();
    orders.orders.set('o1', { id: 'o1', status: 'PACKING', paymentMethod: 'COD' });
    pendingShipments.add('o1');

    const error = await service.change('o1', 'CANCEL', { actorUserId: STAFF, reason: 'r' }).catch((reason: unknown) => reason);

    expect(error).toBeInstanceOf(ConflictError);
    expect(error).toMatchObject({ code: 'shipment_creation_pending' });
    expect(orders.orders.get('o1')?.status).toBe('PACKING');
    expect([calls, codCancels, orders.changes, audit.entries]).toEqual([[], [], [], []]);
  });

  it('T9: a bulk cancel reports the pending order on its own', async () => {
    const { orders, service, pendingShipments } = setup();
    orders.orders.set('o1', { id: 'o1', status: 'PACKING', paymentMethod: 'COD' });
    orders.orders.set('o2', { id: 'o2', status: 'PACKING', paymentMethod: 'COD' });
    pendingShipments.add('o1');

    const results = await service.changeMany(['o1', 'o2'], 'CANCEL', { actorUserId: STAFF, reason: 'r' });

    expect(results.map((result) => result.ok)).toEqual([false, true]);
  });
});

describe('StaffOrderTransitionsService — shipment incident (T14, business/05 §4.7)', () => {
  async function shipping(options: { exception: boolean; paymentMethod?: LockedOrder['paymentMethod'] }) {
    const ctx = setup();
    ctx.orders.orders.set('o1', { id: 'o1', status: 'SHIPPING', paymentMethod: options.paymentMethod ?? 'COD' });
    if (options.exception) await ctx.flags.add({ orderId: 'o1', type: 'SHIPMENT_EXCEPTION', details: { ghnStatus: 'lost' } });
    return ctx;
  }

  it.each(['NOT_LEFT_WAREHOUSE', 'LOST_OR_DAMAGED'] as const)(
    'T14, BR-VCH-08: goods %s cancels the COD receivable, resolves the exception and returns neither stock nor the voucher use [TC-SOPS-006]',
    async (goods) => {
      const { orders, audit, calls, codCancels, flags, outbox, service } = await shipping({ exception: true });

      const detail = await service.change('o1', 'CANCEL', { actorUserId: STAFF, reason: 'GHN làm mất', goods });

      expect(detail.status).toBe('CANCELLED');
      expect(orders.effects).toEqual([{ goodsAtCancel: goods }]);
      expect([calls, codCancels]).toEqual([[], ['o1']]);
      expect(flags.resolutions.get('flag-1')).toEqual({ resolvedById: STAFF, resolvedAt: NOW });
      expect(outbox.events).toEqual([{ type: 'ordering.order-cancelled', aggregateType: 'order', aggregateId: 'o1', payload: { orderId: 'o1' } }]);
      expect(orders.changes[0]).toMatchObject({ transition: 'T14', fromStatus: 'SHIPPING', reason: 'GHN làm mất' });
      expect(audit.entries).toEqual([
        {
          actorUserId: STAFF,
          action: 'order.cancel',
          entityType: 'order',
          entityId: 'o1',
          before: { status: 'SHIPPING' },
          after: { status: 'CANCELLED', goodsAtCancel: goods },
          reason: 'GHN làm mất',
        },
      ]);
    },
  );

  it.each([
    ['no open exception', { exception: false }, 'LOST_OR_DAMAGED', ConflictError],
    ['an online order (Ticket 106)', { exception: true, paymentMethod: 'ONLINE' }, 'LOST_OR_DAMAGED', ConflictError],
    ['no goods choice', { exception: true }, undefined, InvalidInputError],
  ] as const)('T14, US-609 AC3, AC4: %s is rejected with no side effect [TC-SOPS-007]', async (_case, options, goods, expected) => {
    const { orders, audit, codCancels, flags, outbox, service } = await shipping(options);

    await expect(service.change('o1', 'CANCEL', { actorUserId: STAFF, reason: 'r', goods })).rejects.toBeInstanceOf(expected);

    expect(orders.orders.get('o1')?.status).toBe('SHIPPING');
    expect([orders.changes, audit.entries, codCancels, flags.resolutions.size, outbox.events]).toEqual([[], [], [], 0, []]);
  });

  it('T14: an order GHN already reported delivered or returned waits for that result instead of being cancelled [TC-SOPS-017]', async () => {
    const { orders, codCancels, outbox, reportedShipments, service } = await shipping({ exception: true });
    reportedShipments.add('o1');

    const error = await service
      .change('o1', 'CANCEL', { actorUserId: STAFF, reason: 'r', goods: 'LOST_OR_DAMAGED' })
      .catch((reason: unknown) => reason);

    expect(error).toBeInstanceOf(ConflictError);
    expect(error).toMatchObject({ code: 'invalid_transition' });
    expect([orders.orders.get('o1')?.status, codCancels, outbox.events]).toEqual(['SHIPPING', [], []]);
  });

  it('T9: a goods choice on an order that is not shipping is 400, so Staff is never told it was kept [TC-SOPS-007]', async () => {
    const { orders, calls, service } = setup();
    orders.orders.set('o1', { id: 'o1', status: 'PACKING', paymentMethod: 'COD' });

    await expect(service.change('o1', 'CANCEL', { actorUserId: STAFF, reason: 'r', goods: 'NOT_LEFT_WAREHOUSE' })).rejects.toBeInstanceOf(
      InvalidInputError,
    );
    expect([orders.orders.get('o1')?.status, calls]).toEqual(['PACKING', []]);
  });
});
