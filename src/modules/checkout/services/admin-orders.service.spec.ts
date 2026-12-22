import { describe, expect, it } from 'vitest';
import { NotFoundError } from '#src/common/errors/business-errors.js';
import type { Paginated } from '#src/common/pagination/paginate.js';
import type { UserProfileService } from '#src/modules/user-profile/services/user-profile.service.js';
import { AdminOrdersService } from '#src/modules/checkout/services/admin-orders.service.js';
import { AdminOrderRepository } from '#src/modules/checkout/services/contracts/admin-order.repository.js';
import type { AdminOrderQuery, AdminOrderRecord, AdminOrderSummary } from '#src/modules/checkout/models/admin-order.model.js';

function record(overrides: Partial<AdminOrderRecord> = {}): AdminOrderRecord {
  return {
    id: 'order-1',
    customerId: 'customer-1',
    orderNumber: 'FS2612-ABC123',
    status: 'PLACED',
    paymentMethod: 'COD',
    placedAt: new Date('2026-12-21T00:00:00Z'),
    contactName: 'Buyer',
    contactPhone: '0999000111',
    contactEmail: null,
    shippingProvinceCode: '79',
    shippingWardCode: '26734',
    shippingAddress: '1 Street',
    subtotal: 100_000,
    discount: 0,
    shippingFee: 30_000,
    total: 130_000,
    voucherCode: null,
    items: [],
    statusHistory: [],
    ...overrides,
  };
}

class FakeAdminOrders extends AdminOrderRepository {
  queries: AdminOrderQuery[] = [];
  orders = new Map<string, AdminOrderRecord>();
  returnedCalls: [string, string][] = [];

  async findPage(query: AdminOrderQuery): Promise<Paginated<AdminOrderSummary>> {
    this.queries.push(query);
    return { data: [], meta: { page: query.page, limit: query.limit, total: 0, totalPages: 0 } };
  }

  async findById(orderId: string): Promise<AdminOrderRecord | null> {
    return this.orders.get(orderId) ?? null;
  }

  async countOtherReturnedToSender(contactPhone: string, orderId: string): Promise<number> {
    this.returnedCalls.push([contactPhone, orderId]);
    return 2;
  }

  lockById(): Promise<null> {
    throw new Error('not used');
  }
  updateStatusIf(): Promise<boolean> {
    throw new Error('not used');
  }
  addStatusChange(): Promise<void> {
    throw new Error('not used');
  }
}

function setup() {
  const orders = new FakeAdminOrders();
  const nameCalls: string[][] = [];
  const profiles = {
    fullNamesOf: async (ids: string[]) => {
      nameCalls.push(ids);
      return new Map<string, string | null>([['staff-1', 'Shop Manager']]);
    },
  } as unknown as UserProfileService;
  return { orders, nameCalls, service: new AdminOrdersService(orders, profiles) };
}

describe('AdminOrdersService', () => {
  it('US-601 AC1: passes the filters to the repository as given [TC-SORD-001]', async () => {
    const { orders, service } = setup();
    const query: AdminOrderQuery = { page: 2, limit: 10, status: 'PLACED', paymentMethod: 'COD', q: '0999000111', customerId: 'c-1' };
    await service.list(query);
    expect(orders.queries).toEqual([query]);
  });

  it('an unknown order is 404 Order not found [TC-SORD-002]', async () => {
    const { service } = setup();
    await expect(service.get('missing', { canManage: true })).rejects.toEqual(new NotFoundError('Order not found'));
  });

  it('US-602, US-604: the detail names who changed the status and offers the Staff actions of its status [TC-SORD-002]', async () => {
    const { orders, nameCalls, service } = setup();
    const at = new Date('2026-12-22T00:00:00Z');
    orders.orders.set(
      'order-1',
      record({
        status: 'CONFIRMED',
        statusHistory: [
          { fromStatus: 'PLACED', toStatus: 'CONFIRMED', transition: 'T6', actorType: 'STAFF', actorUserId: 'staff-1', reason: null, createdAt: at },
          { fromStatus: 'CONFIRMED', toStatus: 'CONFIRMED', transition: 'X', actorType: 'SYSTEM', actorUserId: null, reason: null, createdAt: at },
        ],
      }),
    );
    const detail = await service.get('order-1', { canManage: true });
    expect(nameCalls).toEqual([['staff-1']]);
    expect(detail.statusHistory.map(({ actorName }) => actorName)).toEqual(['Shop Manager', null]);
    expect(detail.allowedActions).toEqual(['START_PACKING', 'CANCEL']);
  });

  it('US-602, US-604: a caller without OPERATIONS_ORDER_MANAGE gets no action [TC-SORD-002]', async () => {
    const { orders, service } = setup();
    orders.orders.set('order-1', record());
    expect((await service.get('order-1', { canManage: false })).allowedActions).toEqual([]);
  });

  it('BR-ORD-11: a COD order counts the other returned-to-sender orders of its contact phone [TC-SORD-005]', async () => {
    const { orders, service } = setup();
    orders.orders.set('order-1', record());
    expect((await service.get('order-1', { canManage: true })).previousReturnedToSenderCount).toBe(2);
    expect(orders.returnedCalls).toEqual([['0999000111', 'order-1']]);
  });

  it('BR-ORD-11: an online order has no returned-to-sender count and asks no name for an empty history [TC-SORD-005]', async () => {
    const { orders, nameCalls, service } = setup();
    orders.orders.set('order-1', record({ paymentMethod: 'ONLINE' }));
    const detail = await service.get('order-1', { canManage: true });
    expect(detail.previousReturnedToSenderCount).toBeNull();
    expect(orders.returnedCalls).toEqual([]);
    expect(nameCalls).toEqual([]);
  });
});
