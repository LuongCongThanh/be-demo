import { describe, expect, it } from 'vitest';
import { InMemoryAuditLog } from '#src/infrastructure/audit/testing/in-memory-audit-log.js';
import { FakeClock } from '#src/infrastructure/clock/testing/fake-clock.js';
import { RecurringJobRegistry } from '#src/infrastructure/queue/recurring-job-registry.service.js';
import type { AdminOrderRepository } from '#src/modules/checkout/services/contracts/admin-order.repository.js';
import type { ReturnsRefundsService } from '#src/modules/returns-refunds/services/returns-refunds.service.js';
import { OrderCompletionService } from '#src/modules/checkout/services/order-completion.service.js';
import type { LockedOrder, NewOrderStatusChange, OrderStatusEffects } from '#src/modules/checkout/models/buyer-order.model.js';

const NOW = new Date('2027-01-08T10:00:00.000Z');
const WEEK = 7 * 24 * 60 * 60_000;

function setup(rows: (LockedOrder & { deliveredAt: Date })[]) {
  const store = new Map(rows.map((row) => [row.id, row]));
  const changes: NewOrderStatusChange[] = [];
  const effects: (OrderStatusEffects | undefined)[] = [];
  const broken = new Set<string>();
  const orders = {
    // Như adapter: giao không sau mốc; `status` cũ để giả một lượt chạy khác đã chuyển đơn sau khi chọn.
    findDeliveredBy: async (deliveredBy: Date, limit: number, except: string[]) =>
      [...store.values()]
        .filter((row) => row.deliveredAt <= deliveredBy && !except.includes(row.id))
        .map(({ id }) => id)
        .slice(0, limit),
    lockById: async (id: string) => {
      if (broken.has(id)) throw new Error('lock timeout');
      return store.get(id) ?? null;
    },
    updateStatusIf: async (id: string, from: LockedOrder['status'], to: LockedOrder['status'], effect?: OrderStatusEffects) => {
      const row = store.get(id);
      if (row?.status !== from) return false;
      store.set(id, { ...row, status: to });
      effects.push(effect);
      return true;
    },
    addStatusChange: async (change: NewOrderStatusChange) => void changes.push(change),
  } as unknown as AdminOrderRepository;
  const openReturns = new Set<string>();
  const returns = { hasOpen: async (id: string) => openReturns.has(id) } as unknown as ReturnsRefundsService;
  const registry = new RecurringJobRegistry();
  const service = new OrderCompletionService(registry, orders, returns, new InMemoryAuditLog().runner, new FakeClock(NOW));
  const statusOf = (id: string) => store.get(id)?.status;
  return { service, registry, changes, effects, broken, openReturns, statusOf };
}

const delivered = (id: string, agoMs: number, status: LockedOrder['status'] = 'DELIVERED') =>
  ({ id, status, paymentMethod: 'COD', deliveredAt: new Date(NOW.getTime() - agoMs) }) as const;

describe('OrderCompletionService', () => {
  it('T13: 7 × 24 hours after delivery the order completes at the time of the run, one millisecond earlier it does not [TC-SOPS-010]', async () => {
    const { service, changes, effects, statusOf } = setup([delivered('short', WEEK - 1), delivered('exact', WEEK), delivered('past', WEEK + 1)]);

    await service.completeDue();

    expect(['short', 'exact', 'past'].map(statusOf)).toEqual(['DELIVERED', 'COMPLETED', 'COMPLETED']);
    expect(effects).toEqual([{ completedAt: NOW }, { completedAt: NOW }]);
    expect(changes[0]).toEqual({
      orderId: 'exact',
      fromStatus: 'DELIVERED',
      toStatus: 'COMPLETED',
      transition: 'T13',
      actorType: 'SYSTEM',
      actorUserId: null,
      reason: null,
    });
  });

  it('T13: an order another run completed is skipped and a failing order does not stop the next one [TC-SOPS-011]', async () => {
    const { service, changes, broken, statusOf } = setup([delivered('done', WEEK, 'COMPLETED'), delivered('broken', WEEK), delivered('next', WEEK)]);
    broken.add('broken');

    await service.completeDue();

    expect(['broken', 'next'].map(statusOf)).toEqual(['DELIVERED', 'COMPLETED']);
    expect(changes.map(({ orderId }) => orderId)).toEqual(['next']);
  });

  it('T13: an order with an open return stays delivered long past 7 days, and completes once the return is closed [TC-RTN-019]', async () => {
    const { service, changes, openReturns, statusOf } = setup([delivered('returning', 3 * WEEK), delivered('other', WEEK)]);
    openReturns.add('returning');

    await service.completeDue();
    expect(['returning', 'other'].map(statusOf)).toEqual(['DELIVERED', 'COMPLETED']);

    openReturns.clear();
    await service.completeDue();
    expect(statusOf('returning')).toBe('COMPLETED');
    expect(changes.map(({ orderId }) => orderId)).toEqual(['other', 'returning']);
  });

  it('T13: a full batch of held orders does not keep later orders from completing in the same run [TC-RTN-019]', async () => {
    const held = Array.from({ length: 500 }, (_, index) => delivered(`held-${index}`, 2 * WEEK));
    const { service, changes, openReturns } = setup([...held, delivered('next', WEEK)]);
    for (const { id } of held) openReturns.add(id);

    await service.completeDue();

    expect(changes.map(({ orderId }) => orderId)).toEqual(['next']);
  });

  it('T13: the job runs every hour', () => {
    const { service, registry } = setup([]);
    service.onModuleInit();
    expect(registry.list().map(({ name, everyMs }) => [name, everyMs])).toEqual([['checkout.complete-delivered-orders', 3_600_000]]);
  });
});
