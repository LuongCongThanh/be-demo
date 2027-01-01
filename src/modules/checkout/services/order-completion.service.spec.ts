import { describe, expect, it } from 'vitest';
import { InMemoryAuditLog } from '#src/infrastructure/audit/testing/in-memory-audit-log.js';
import { FakeClock } from '#src/infrastructure/clock/testing/fake-clock.js';
import { RecurringJobRegistry } from '#src/infrastructure/queue/recurring-job-registry.service.js';
import type { AdminOrderRepository } from '#src/modules/checkout/services/contracts/admin-order.repository.js';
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
    findDeliveredBy: async (deliveredBy: Date) => [...store.values()].filter((row) => row.deliveredAt <= deliveredBy).map(({ id }) => id),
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
  const registry = new RecurringJobRegistry();
  const service = new OrderCompletionService(registry, orders, new InMemoryAuditLog().runner, new FakeClock(NOW));
  const statusOf = (id: string) => store.get(id)?.status;
  return { service, registry, changes, effects, broken, statusOf };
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

  it('T13: the job runs every hour', () => {
    const { service, registry } = setup([]);
    service.onModuleInit();
    expect(registry.list().map(({ name, everyMs }) => [name, everyMs])).toEqual([['checkout.complete-delivered-orders', 3_600_000]]);
  });
});
