import { describe, expect, it } from 'vitest';
import { NotFoundError } from '#src/common/errors/business-errors.js';
import { InMemoryDataAccessLog } from '#src/infrastructure/data-access-log/testing/in-memory-data-access-log.js';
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
    shippingWardCode: '26740',
    shippingAddress: '1 Street',
    subtotal: 100_000,
    discount: 0,
    shippingFee: 30_000,
    total: 130_000,
    voucherCode: null,
    items: [],
    statusHistory: [],
    openFlags: [],
    goodsAtCancel: null,
    restockedAt: null,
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
  findShipmentSource(): Promise<null> {
    throw new Error('not used');
  }
  updateStatusIf(): Promise<boolean> {
    throw new Error('not used');
  }
  addStatusChange(): Promise<void> {
    throw new Error('not used');
  }
  findDeliveredBy(): Promise<string[]> {
    throw new Error('not used');
  }
}

const VIEWER = { actorUserId: 'staff-9' };

function setup() {
  const orders = new FakeAdminOrders();
  const nameCalls: string[][] = [];
  const profiles = {
    fullNamesOf: async (ids: string[]) => {
      nameCalls.push(ids);
      return new Map<string, string | null>([['staff-1', 'Shop Manager']]);
    },
  } as unknown as UserProfileService;
  const accessLog = new InMemoryDataAccessLog();
  return { orders, nameCalls, accessLog, service: new AdminOrdersService(orders, profiles, accessLog) };
}

describe('AdminOrdersService', () => {
  it('US-601 AC1: passes the filters to the repository as given [TC-SORD-001]', async () => {
    const { orders, service } = setup();
    const query: AdminOrderQuery = { page: 2, limit: 10, status: 'PLACED', paymentMethod: 'COD', q: '0999000111', customerId: 'c-1' };
    await service.list(query, VIEWER);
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

  it('US-601 AC2: the detail keeps the open flags with their details [TC-SOPS-001]', async () => {
    const { orders, service } = setup();
    const openFlags = [
      { id: 'flag-1', type: 'SHIPMENT_CREATION_FAILED' as const, details: { error: 'PHONE_INVALID' }, createdAt: new Date('2026-12-22T00:00:00Z') },
    ];
    orders.orders.set('order-1', record({ openFlags }));
    expect((await service.get('order-1', { canManage: false })).openFlags).toEqual(openFlags);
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

describe('AdminOrdersService access log (CMP-07, Ticket 116)', () => {
  it('CMP-07 (AC01, AC04): viewing an order records VIEW_ORDER with the order and the account that placed it', async () => {
    const { orders, accessLog, service } = setup();
    orders.orders.set('order-1', record());

    await service.view('order-1', { canManage: true, ...VIEWER });

    expect(accessLog.entries).toEqual([{ action: 'VIEW_ORDER', staffUserId: 'staff-9', orderId: 'order-1', subjectUserId: 'customer-1' }]);
  });

  it('CMP-07 (AC04): a legacy order without account records a null subject', async () => {
    const { orders, accessLog, service } = setup();
    orders.orders.set('order-1', record({ customerId: null }));

    await service.view('order-1', { canManage: false, ...VIEWER });

    expect(accessLog.entries).toEqual([{ action: 'VIEW_ORDER', staffUserId: 'staff-9', orderId: 'order-1', subjectUserId: null }]);
  });

  it('CMP-07 (AC02): get, an unknown order and the list without a phone record nothing', async () => {
    const { orders, accessLog, service } = setup();
    orders.orders.set('order-1', record());

    await service.get('order-1', { canManage: true });
    await expect(service.view('missing', { canManage: true, ...VIEWER })).rejects.toBeInstanceOf(NotFoundError);
    await service.list({ page: 1, limit: 20 }, VIEWER);
    await service.list({ page: 1, limit: 20, q: 'FS2612-ABC123' }, VIEWER);
    await service.list({ page: 1, limit: 20, customerId: 'customer-1' }, VIEWER);

    expect(accessLog.entries).toEqual([]);
  });

  it('CMP-07 (AC01, AC03): a phone search records SEARCH_BY_PHONE with the trimmed phone for the adapter to hash', async () => {
    const { accessLog, service } = setup();

    await service.list({ page: 1, limit: 20, q: ' 0999000111 ' }, VIEWER);

    expect(accessLog.entries).toEqual([{ action: 'SEARCH_BY_PHONE', staffUserId: 'staff-9', phone: '0999000111' }]);
  });

  it('CMP-07 (AC06): a failing access log write fails the detail and the phone search', async () => {
    const { orders, accessLog, service } = setup();
    orders.orders.set('order-1', record());
    accessLog.failWith = new Error('db down');

    await expect(service.view('order-1', { canManage: true, ...VIEWER })).rejects.toThrow('db down');
    await expect(service.list({ page: 1, limit: 20, q: '0999000111' }, VIEWER)).rejects.toThrow('db down');
  });
});
