import { beforeEach, describe, expect, it } from 'vitest';
import { InMemoryAuditLog } from '#src/infrastructure/audit/testing/in-memory-audit-log.js';
import { FakeClock } from '#src/infrastructure/clock/testing/fake-clock.js';
import { ReturnRequestsService, type ReturnInput } from '#src/modules/returns-refunds/services/return-requests.service.js';
import type { ReturnStatus } from '#src/modules/returns-refunds/models/return.model.js';
import {
  DELIVERED_AT,
  deliveredOrder,
  InMemoryOrderDirectory,
  InMemoryRefundRepository,
  InMemoryReturnRepository,
  orderLine,
} from '#src/modules/returns-refunds/testing/in-memory-returns-refunds.js';

const DAY = 24 * 60 * 60_000;
const STAFF = 'staff-1';

describe('ReturnRequestsService', () => {
  let orders: InMemoryOrderDirectory;
  let returns: InMemoryReturnRepository;
  let audit: InMemoryAuditLog;
  let clock: FakeClock;
  let service: ReturnRequestsService;

  beforeEach(() => {
    const sale = orderLine({ id: 'sale', variantId: 'variant-2', unitPrice: 99_999n });
    orders = new InMemoryOrderDirectory([
      deliveredOrder({ items: [orderLine(), sale] }),
      deliveredOrder({ id: 'shipping', status: 'SHIPPING', deliveredAt: null }),
      deliveredOrder({ id: 'completed', status: 'COMPLETED' }),
      deliveredOrder({ id: 'undated', deliveredAt: null }),
    ]);
    const refunds = new InMemoryRefundRepository();
    returns = new InMemoryReturnRepository(refunds);
    audit = new InMemoryAuditLog();
    clock = new FakeClock(new Date(DELIVERED_AT.getTime() + DAY));
    service = new ReturnRequestsService(returns, refunds, orders, audit, audit.runner, clock);
  });

  const input = (overrides: Partial<ReturnInput> = {}): ReturnInput => ({
    reason: 'DEFECTIVE',
    channel: 'HOTLINE',
    items: [{ orderItemId: 'line-1', quantity: 1 }],
    ...overrides,
  });
  const inStatus = async (status: ReturnStatus, overrides: Partial<ReturnInput> = {}) => {
    const { id } = await service.record('order-1', input(overrides), STAFF);
    returns.save({ ...returns.rows.get(id)!, status });
    audit.entries.length = 0;
    return id;
  };

  it('BR-RET-01: the request time is the clock of the server, the order is locked and the creation audited [TC-RTN-001]', async () => {
    const created = await service.record('order-1', input(), STAFF);

    expect(created).toMatchObject({ status: 'RECORDED', requestedAt: clock.now(), refund: null });
    expect(orders.locks).toEqual(['order-1']);
    expect(audit.entries).toMatchObject([{ action: 'return.create', actorUserId: STAFF, entityId: created.id }]);
  });

  it.each(['shipping', 'completed', 'undated'])('BR-RET-01: a %s order cannot be returned [TC-RTN-002]', async (orderId) => {
    await expect(service.record(orderId, input(), STAFF)).rejects.toMatchObject({ code: 'return_not_allowed' });
    expect(returns.rows.size).toBe(0);
  });

  it('BR-RET-01: one second past 7 x 24 hours is refused [TC-RTN-001]', async () => {
    clock.set(new Date(DELIVERED_AT.getTime() + 7 * DAY + 1_000));
    await expect(service.record('order-1', input(), STAFF)).rejects.toMatchObject({ code: 'return_not_allowed' });
  });

  it('BR-RET-08: a second return can only take what the first one left [TC-RTN-002]', async () => {
    await service.record('order-1', input({ items: [{ orderItemId: 'line-1', quantity: 2 }] }), STAFF);

    await expect(service.record('order-1', input({ items: [{ orderItemId: 'line-1', quantity: 2 }] }), STAFF)).rejects.toMatchObject({
      code: 'return_quantity_exceeded',
    });
    await service.record('order-1', input(), STAFF);
    await expect(service.record('order-1', input(), STAFF)).rejects.toMatchObject({ code: 'return_quantity_exceeded' });
  });

  it.each(['RECORDED', 'RECEIVED'] as const)('BR-RET-10: the reason of a %s return can change, once per real edit [TC-RTN-004]', async (status) => {
    const id = await inStatus(status);

    expect(await service.changeReason(id, 'WRONG_ITEM', STAFF)).toMatchObject({ reason: 'WRONG_ITEM', status });
    await service.changeReason(id, 'WRONG_ITEM', STAFF);

    expect(audit.entries).toMatchObject([{ action: 'return.reason-update', before: { reason: 'DEFECTIVE' }, after: { reason: 'WRONG_ITEM' } }]);
  });

  it.each(['ACCEPTED', 'REJECTED'] as const)('BR-RET-10: the reason of a %s return is fixed [TC-RTN-005]', async (status) => {
    const id = await inStatus(status);
    await expect(service.changeReason(id, 'WRONG_ITEM', STAFF)).rejects.toMatchObject({ code: 'invalid_transition' });
    expect(audit.entries).toEqual([]);
  });

  it('BR-RET-03: a return with an item at more than 50% off cannot become a change of mind [TC-RTN-005]', async () => {
    const id = await inStatus('RECEIVED', { items: [{ orderItemId: 'sale', quantity: 1 }] });
    await expect(service.changeReason(id, 'CHANGED_MIND', STAFF)).rejects.toMatchObject({ code: 'return_reason_not_allowed' });
    expect(returns.rows.get(id)).toMatchObject({ reason: 'DEFECTIVE' });
  });

  it('BR-RET-03: another item of the order at more than 50% off does not block a change of mind [TC-RTN-003]', async () => {
    await expect(service.record('order-1', input({ reason: 'CHANGED_MIND' }), STAFF)).resolves.toMatchObject({ reason: 'CHANGED_MIND' });
  });

  it.each(['RECEIVED', 'ACCEPTED', 'REJECTED'] as const)('business/05 §4.4: a %s return cannot be received [TC-RTN-006]', async (status) => {
    const id = await inStatus(status);
    await expect(service.receive(id, STAFF)).rejects.toMatchObject({ code: 'invalid_transition' });
    expect(returns.rows.get(id)).toMatchObject({ status });
  });
});
