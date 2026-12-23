import { describe, expect, it, vi } from 'vitest';
import { ConflictError, NotFoundError } from '#src/common/errors/business-errors.js';
import type { Paginated } from '#src/common/pagination/paginate.js';
import { TransactionRunner } from '#src/infrastructure/database/transaction-runner.port.js';
import type { InventoryService } from '#src/modules/inventory/services/inventory.service.js';
import type { VoucherService } from '#src/modules/voucher/services/voucher.service.js';
import type { PaymentService } from '#src/modules/payment/services/payment.service.js';
import { BuyerOrdersService } from '#src/modules/checkout/services/buyer-orders.service.js';
import { BuyerOrderRepository } from '#src/modules/checkout/services/contracts/buyer-order.repository.js';
import type {
  BuyerOrderDetail,
  BuyerOrderQuery,
  BuyerOrderSummary,
  LockedOrder,
  NewOrderStatusChange,
} from '#src/modules/checkout/models/buyer-order.model.js';

const USER = 'user-1';

function detail(overrides: Partial<BuyerOrderDetail> = {}): BuyerOrderDetail {
  return {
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
    ...overrides,
  };
}

class FakeBuyerOrders extends BuyerOrderRepository {
  pageCalls: { userId: string; query: BuyerOrderQuery }[] = [];
  orders = new Map<string, { userId: string; order: BuyerOrderDetail }>();

  async findPageByUser(userId: string, query: BuyerOrderQuery): Promise<Paginated<BuyerOrderSummary>> {
    this.pageCalls.push({ userId, query });
    return { data: [], meta: { page: query.page, limit: query.limit, total: 0, totalPages: 0 } };
  }

  async findByNumberForUser(orderNumber: string, userId: string): Promise<BuyerOrderDetail | null> {
    const found = this.orders.get(orderNumber);
    return found && found.userId === userId ? found.order : null;
  }

  async lockByNumberForUser(orderNumber: string, userId: string): Promise<LockedOrder | null> {
    const found = this.orders.get(orderNumber);
    if (!found || found.userId !== userId) return null;
    return { id: `id-${orderNumber}`, status: found.order.status, paymentMethod: found.order.paymentMethod };
  }

  /** `false` mô phỏng request đồng thời đã đổi trạng thái giữa lúc đọc và lúc ghi. */
  concurrentWinner = false;
  async updateStatusIf(orderId: string, from: LockedOrder['status'], to: LockedOrder['status']): Promise<boolean> {
    if (this.concurrentWinner) return false;
    const found = [...this.orders.values()].find(({ order }) => `id-${order.orderNumber}` === orderId);
    if (!found || found.order.status !== from) return false;
    found.order = { ...found.order, status: to };
    return true;
  }

  changes: NewOrderStatusChange[] = [];
  async addStatusChange(change: NewOrderStatusChange): Promise<void> {
    this.changes.push(change);
  }
}

class InlineTransactionRunner extends TransactionRunner {
  run<T>(work: () => Promise<T>): Promise<T> {
    return work();
  }
}

function setup(repo = new FakeBuyerOrders()) {
  const inventory = { returnAwaitingDispatch: vi.fn() };
  const vouchers = { releaseUsage: vi.fn() };
  const payments = { cancelCodReceivable: vi.fn(() => Promise.resolve(true)) };
  const service = new BuyerOrdersService(
    repo,
    inventory as unknown as InventoryService,
    vouchers as unknown as VoucherService,
    payments as unknown as PaymentService,
    new InlineTransactionRunner(),
  );
  return { service, repo, inventory, vouchers, payments };
}

describe('BuyerOrdersService — view', () => {
  it('US-402 AC1: lists only the caller orders with the page, limit and status asked [TC-ORD-001]', async () => {
    const repo = new FakeBuyerOrders();
    const result = await setup(repo).service.list(USER, { page: 2, limit: 5, status: 'CANCELLED' });

    expect(repo.pageCalls).toEqual([{ userId: USER, query: { page: 2, limit: 5, status: 'CANCELLED' } }]);
    expect(result.meta).toEqual({ page: 2, limit: 5, total: 0, totalPages: 0 });
  });

  it('BR-ORD-02: returns the owner detail as stored [TC-ORD-002]', async () => {
    const repo = new FakeBuyerOrders();
    const order = detail();
    repo.orders.set(order.orderNumber, { userId: USER, order });

    await expect(setup(repo).service.get(USER, order.orderNumber)).resolves.toBe(order);
  });

  it('another account order and an unknown code are the same 404 [TC-ORD-003]', async () => {
    const repo = new FakeBuyerOrders();
    const order = detail();
    repo.orders.set(order.orderNumber, { userId: 'someone-else', order });
    const { service } = setup(repo);

    await expect(service.get(USER, order.orderNumber)).rejects.toThrow(new NotFoundError('Order not found'));
    await expect(service.get(USER, 'FS2612-NOPE00')).rejects.toThrow(new NotFoundError('Order not found'));
  });
});

describe('BuyerOrdersService — cancel', () => {
  it('T7: cancels a PLACED COD order, returns stock and voucher once and records the change [TC-ORD-004]', async () => {
    const { service, repo, inventory, vouchers } = setup();
    repo.orders.set('FS2612-ABC123', { userId: USER, order: detail() });

    const result = await service.cancel(USER, 'FS2612-ABC123');

    expect(result.status).toBe('CANCELLED');
    expect(inventory.returnAwaitingDispatch).toHaveBeenCalledExactlyOnceWith('id-FS2612-ABC123');
    expect(vouchers.releaseUsage).toHaveBeenCalledExactlyOnceWith('id-FS2612-ABC123');
    expect(repo.changes).toEqual([
      {
        orderId: 'id-FS2612-ABC123',
        fromStatus: 'PLACED',
        toStatus: 'CANCELLED',
        transition: 'T7',
        actorType: 'BUYER',
        actorUserId: USER,
        reason: null,
      },
    ]);
  });

  it('T7: a buyer cancel of a COD order cancels its COD receivable once, after the status change', async () => {
    const { service, repo, payments } = setup();
    repo.orders.set('FS2612-ABC123', { userId: USER, order: detail({ status: 'CONFIRMED' }) });
    const statusAtCall: string[] = [];
    payments.cancelCodReceivable.mockImplementation(async () => {
      statusAtCall.push(repo.orders.get('FS2612-ABC123')!.order.status);
      return true;
    });

    await service.cancel(USER, 'FS2612-ABC123');

    expect(payments.cancelCodReceivable).toHaveBeenCalledExactlyOnceWith('id-FS2612-ABC123');
    expect(statusAtCall).toEqual(['CANCELLED']);
  });

  it('T7: a refused cancel (PACKING, or a concurrent cancel won first) leaves the COD receivable alone', async () => {
    const { service, repo, payments } = setup();
    repo.orders.set('FS2612-PACK01', { userId: USER, order: detail({ orderNumber: 'FS2612-PACK01', status: 'PACKING' }) });
    repo.orders.set('FS2612-RACE01', { userId: USER, order: detail({ orderNumber: 'FS2612-RACE01' }) });

    await expect(service.cancel(USER, 'FS2612-PACK01')).rejects.toThrow(ConflictError);
    repo.concurrentWinner = true;
    await expect(service.cancel(USER, 'FS2612-RACE01')).rejects.toThrow(ConflictError);
    expect(payments.cancelCodReceivable).not.toHaveBeenCalled();
  });

  it('US-403 AC2: a PACKING order is 409 invalid_transition with no side effect [TC-ORD-004]', async () => {
    const { service, repo, inventory, vouchers } = setup();
    repo.orders.set('FS2612-ABC123', { userId: USER, order: detail({ status: 'PACKING' }) });

    const error = await service.cancel(USER, 'FS2612-ABC123').catch((caught: unknown) => caught);

    expect(error).toBeInstanceOf(ConflictError);
    expect(error).toMatchObject({ message: 'Order cannot be cancelled in status PACKING', code: 'invalid_transition' });
    expect(inventory.returnAwaitingDispatch).not.toHaveBeenCalled();
    expect(vouchers.releaseUsage).not.toHaveBeenCalled();
    expect(repo.changes).toEqual([]);
  });

  it("another Customer's order is 404 and nothing changes [TC-ORD-006]", async () => {
    const { service, repo, inventory } = setup();
    repo.orders.set('FS2612-ABC123', { userId: 'someone-else', order: detail() });

    await expect(service.cancel(USER, 'FS2612-ABC123')).rejects.toThrow(new NotFoundError('Order not found'));
    expect(inventory.returnAwaitingDispatch).not.toHaveBeenCalled();
    expect(repo.orders.get('FS2612-ABC123')?.order.status).toBe('PLACED');
  });

  it('a concurrent cancel that changed the status first makes this one 409 with no side effect [TC-ORD-007]', async () => {
    const { service, repo, inventory, vouchers } = setup();
    repo.orders.set('FS2612-ABC123', { userId: USER, order: detail() });
    repo.concurrentWinner = true;

    await expect(service.cancel(USER, 'FS2612-ABC123')).rejects.toThrow(ConflictError);
    expect(inventory.returnAwaitingDispatch).not.toHaveBeenCalled();
    expect(vouchers.releaseUsage).not.toHaveBeenCalled();
    expect(repo.changes).toEqual([]);
  });
});
