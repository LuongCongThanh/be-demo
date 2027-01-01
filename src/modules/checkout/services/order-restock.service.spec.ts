import { describe, expect, it } from 'vitest';
import { NotFoundError } from '#src/common/errors/business-errors.js';
import { InMemoryAuditLog } from '#src/infrastructure/audit/testing/in-memory-audit-log.js';
import { FakeClock } from '#src/infrastructure/clock/testing/fake-clock.js';
import type { InventoryService } from '#src/modules/inventory/services/inventory.service.js';
import type { AdminOrdersService } from '#src/modules/checkout/services/admin-orders.service.js';
import { OrderSnapshotRepository } from '#src/modules/checkout/services/contracts/order-snapshot.repository.js';
import { InMemoryOrderFlagRepository } from '#src/modules/checkout/testing/in-memory-order-flag.repository.js';
import { OrderRestockService } from '#src/modules/checkout/services/order-restock.service.js';
import type { OrderSnapshot } from '#src/modules/checkout/models/order-snapshot.model.js';

const NOW = new Date('2027-01-05T00:00:00.000Z');

class InMemoryOrderSnapshots extends OrderSnapshotRepository {
  constructor(public order: OrderSnapshot) {
    super();
  }
  lock(orderId: string): Promise<OrderSnapshot | null> {
    return this.find(orderId);
  }
  async find(orderId: string): Promise<OrderSnapshot | null> {
    return orderId === this.order.id ? this.order : null;
  }
  async orderNumbersOf(): Promise<Map<string, string>> {
    return new Map([[this.order.id, this.order.orderNumber]]);
  }
  async markRestocked(_orderId: string, restockedAt: Date): Promise<boolean> {
    if (this.order.restockedAt) return false;
    this.order = { ...this.order, restockedAt };
    return true;
  }
}

function setup(overrides: Partial<OrderSnapshot>) {
  const line = { listPrice: 1n, unitPrice: 1n, voucherDiscount: 0n };
  const snapshots = new InMemoryOrderSnapshots({
    id: 'order-1',
    orderNumber: 'FS2701-AAAAAA',
    status: 'RETURNED_TO_SENDER',
    total: 3n,
    deliveredAt: null,
    goodsAtCancel: null,
    restockedAt: null,
    items: [
      { ...line, id: 'line-1', variantId: 'variant-1', quantity: 2 },
      { ...line, id: 'line-2', variantId: 'variant-2', quantity: 1 },
    ],
    ...overrides,
  });
  const restocked: unknown[][] = [];
  const inventory = { restockReturned: async (...args: unknown[]) => void restocked.push(args) } as unknown as InventoryService;
  const flags = new InMemoryOrderFlagRepository();
  const audit = new InMemoryAuditLog();
  const reads = { get: async (id: string) => ({ id }) } as unknown as AdminOrdersService;
  return {
    service: new OrderRestockService(snapshots, flags, inventory, audit, audit.runner, new FakeClock(NOW), reads),
    restocked,
    audit,
    snapshots,
    flags,
  };
}

describe('OrderRestockService', () => {
  it.each([
    ['RETURNED_TO_SENDER', null],
    ['CANCELLED', 'NOT_LEFT_WAREHOUSE'],
  ] as const)('BR-INV-08, US-607: the goods of a %s order (%s) go back to stock once [TC-RTN-020]', async (status, goodsAtCancel) => {
    const { service, restocked, audit, snapshots } = setup({ status, goodsAtCancel });

    await service.restock('order-1', 'staff-1');
    await expect(service.restock('order-1', 'staff-1')).rejects.toMatchObject({ code: 'restock_not_awaited' });

    const lines = [
      { variantId: 'variant-1', quantity: 2 },
      { variantId: 'variant-2', quantity: 1 },
    ];
    expect(restocked).toEqual([[{ orderId: 'order-1' }, lines, 'staff-1']]);
    expect(snapshots.order).toMatchObject({ status, restockedAt: NOW });
    expect(audit.actions()).toEqual(['order.restock']);
  });

  it.each([
    ['CANCELLED', null],
    ['CANCELLED', 'LOST_OR_DAMAGED'],
    ['SHIPPING', null],
    ['DELIVERED', null],
    ['COMPLETED', null],
  ] as const)('US-607 AC2: a %s order (%s) has nothing to put back [TC-RTN-020]', async (status, goodsAtCancel) => {
    const { service, restocked } = setup({ status, goodsAtCancel });
    await expect(service.restock('order-1', 'staff-1')).rejects.toMatchObject({ code: 'restock_not_awaited' });
    expect(restocked).toEqual([]);
  });

  it('US-607, business/05 §4.7: a cancelled order with an open shipment exception waits, a returned order does not [TC-RTN-021]', async () => {
    const held = setup({ status: 'CANCELLED', goodsAtCancel: 'NOT_LEFT_WAREHOUSE' });
    await held.flags.add({ orderId: 'order-1', type: 'SHIPMENT_EXCEPTION', details: { reason: 'ghn_cancel_refused' } });
    await expect(held.service.restock('order-1', 'staff-1')).rejects.toMatchObject({ code: 'shipment_exception_open' });
    expect(held.restocked).toEqual([]);

    await held.flags.resolve('flag-1', { resolvedById: 'staff-1', resolvedAt: NOW });
    await held.service.restock('order-1', 'staff-1');
    expect(held.restocked).toHaveLength(1);

    const returned = setup({ status: 'RETURNED_TO_SENDER' });
    await returned.flags.add({ orderId: 'order-1', type: 'SHIPMENT_EXCEPTION', details: { ghnStatus: 'exception' } });
    await returned.service.restock('order-1', 'staff-1');
    expect(returned.restocked).toHaveLength(1);
  });

  it('US-607: an unknown order is not found [TC-RTN-021]', async () => {
    await expect(setup({}).service.restock('other', 'staff-1')).rejects.toBeInstanceOf(NotFoundError);
  });
});
