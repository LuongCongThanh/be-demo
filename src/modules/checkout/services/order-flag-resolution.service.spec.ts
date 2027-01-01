import { describe, expect, it } from 'vitest';
import { ConflictError, NotFoundError } from '#src/common/errors/business-errors.js';
import { InMemoryAuditLog } from '#src/infrastructure/audit/testing/in-memory-audit-log.js';
import { FakeClock } from '#src/infrastructure/clock/testing/fake-clock.js';
import type { AdminOrdersService } from '#src/modules/checkout/services/admin-orders.service.js';
import type { AdminOrderRepository } from '#src/modules/checkout/services/contracts/admin-order.repository.js';
import { OrderFlagResolutionService } from '#src/modules/checkout/services/order-flag-resolution.service.js';
import { InMemoryOrderFlagRepository } from '#src/modules/checkout/testing/in-memory-order-flag.repository.js';

const NOW = new Date('2027-01-01T03:00:00.000Z');

async function setup() {
  const flags = new InMemoryOrderFlagRepository();
  await flags.add({ orderId: 'o1', type: 'SHIPPING_FEE_FALLBACK', details: { shippingFee: 30_000 } });
  const known = new Set(['o1', 'o2']);
  const orders = { lockById: async (id: string) => (known.has(id) ? { id } : null) } as unknown as AdminOrderRepository;
  const reads = { get: async (id: string) => ({ id }) } as unknown as AdminOrdersService;
  const audit = new InMemoryAuditLog();
  const service = new OrderFlagResolutionService(orders, flags, audit, audit.runner, new FakeClock(NOW), reads);
  return { flags, audit, service };
}

describe('OrderFlagResolutionService', () => {
  it('US-601 AC2: resolving keeps who and when, and audits the flag before and after [TC-SOPS-002]', async () => {
    const { flags, audit, service } = await setup();

    await expect(service.resolve('o1', 'flag-1', 'staff-1')).resolves.toEqual({ id: 'o1' });

    expect(flags.resolutions.get('flag-1')).toEqual({ resolvedById: 'staff-1', resolvedAt: NOW });
    expect(audit.entries).toEqual([
      {
        actorUserId: 'staff-1',
        action: 'order.flag-resolve',
        entityType: 'order',
        entityId: 'o1',
        before: { flagId: 'flag-1', type: 'SHIPPING_FEE_FALLBACK', resolvedAt: null },
        after: { flagId: 'flag-1', type: 'SHIPPING_FEE_FALLBACK', resolvedAt: NOW.toISOString() },
      },
    ]);
  });

  it('US-601 AC2: an unknown order, a flag of another order and an unknown flag are 404 [TC-SOPS-003]', async () => {
    const { flags, audit, service } = await setup();

    await expect(service.resolve('missing', 'flag-1', 'staff-1')).rejects.toEqual(new NotFoundError('Order not found'));
    await expect(service.resolve('o2', 'flag-1', 'staff-1')).rejects.toEqual(new NotFoundError('Order flag not found'));
    await expect(service.resolve('o1', 'flag-9', 'staff-1')).rejects.toEqual(new NotFoundError('Order flag not found'));
    expect([flags.resolutions.size, audit.entries]).toEqual([0, []]);
  });

  it('US-601 AC2: a flag resolved before is 409 and keeps its first resolver [TC-SOPS-003]', async () => {
    const { flags, audit, service } = await setup();
    await service.resolve('o1', 'flag-1', 'staff-1');

    const error = await service.resolve('o1', 'flag-1', 'staff-2').catch((reason: unknown) => reason);

    expect(error).toBeInstanceOf(ConflictError);
    expect(error).toMatchObject({ code: 'flag_already_resolved' });
    expect(flags.resolutions.get('flag-1')?.resolvedById).toBe('staff-1');
    expect(audit.entries).toHaveLength(1);
  });
});
