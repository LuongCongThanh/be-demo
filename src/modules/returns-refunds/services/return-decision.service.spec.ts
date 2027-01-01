import { beforeEach, describe, expect, it } from 'vitest';
import { InvalidInputError } from '#src/common/errors/business-errors.js';
import { InMemoryAuditLog } from '#src/infrastructure/audit/testing/in-memory-audit-log.js';
import { FakeClock } from '#src/infrastructure/clock/testing/fake-clock.js';
import type { InventoryService } from '#src/modules/inventory/services/inventory.service.js';
import type { PaymentService } from '#src/modules/payment/services/payment.service.js';
import type { LineDecision, ReturnStatus } from '#src/modules/returns-refunds/models/return.model.js';
import { RefundRequestsService } from '#src/modules/returns-refunds/services/refund-requests.service.js';
import { ReturnDecisionService } from '#src/modules/returns-refunds/services/return-decision.service.js';
import {
  DELIVERED_AT,
  deliveredOrder,
  FakeReceipts,
  InMemoryOrderDirectory,
  InMemoryRefundRepository,
  InMemoryReturnRepository,
  orderLine,
} from '#src/modules/returns-refunds/testing/in-memory-returns-refunds.js';

const STAFF = 'staff-1';

describe('ReturnDecisionService', () => {
  let returns: InMemoryReturnRepository;
  let refunds: InMemoryRefundRepository;
  let receipts: FakeReceipts;
  let orders: InMemoryOrderDirectory;
  let restocked: unknown[][];
  let service: ReturnDecisionService;

  beforeEach(() => {
    orders = new InMemoryOrderDirectory([
      deliveredOrder({
        items: [
          orderLine({ unitPrice: 100n, listPrice: 100n, quantity: 3, voucherDiscount: 1n }),
          orderLine({ id: 'line-2', variantId: 'variant-2', quantity: 2 }),
          orderLine({ id: 'free', variantId: 'variant-3', unitPrice: 1n, listPrice: 1n, quantity: 2, voucherDiscount: 1n }),
        ],
      }),
    ]);
    refunds = new InMemoryRefundRepository();
    returns = new InMemoryReturnRepository(refunds);
    receipts = new FakeReceipts();
    receipts.byOrder.set('order-1', { kind: 'COD_COLLECTION', id: 'cod-1', orderId: 'order-1', amountReceived: 630_000n });
    restocked = [];
    const inventory = { restockReturned: async (...args: unknown[]) => void restocked.push(args) } as unknown as InventoryService;
    const audit = new InMemoryAuditLog();
    const requests = new RefundRequestsService(refunds, receipts as unknown as PaymentService);
    service = new ReturnDecisionService(returns, orders, inventory, requests, audit, audit.runner, new FakeClock(DELIVERED_AT));
  });

  async function received(items: [orderItemId: string, quantityReturned: number][], status: ReturnStatus = 'RECEIVED') {
    const created = await returns.create({
      orderId: 'order-1',
      requestedAt: DELIVERED_AT,
      channel: 'ZALO',
      reason: 'DEFECTIVE',
      createdById: STAFF,
      items: items.map(([orderItemId, quantityReturned]) => ({ orderItemId, quantityReturned })),
    });
    return returns.save({ ...created, status });
  }
  const accept = (id: string, index: number, quantityAccepted: number, restock = true): LineDecision => ({
    returnItemId: `${id}-item-${index}`,
    quantityAccepted,
    restock,
  });

  it.each(['RECORDED', 'ACCEPTED', 'REJECTED'] as const)('business/05 §4.4: a %s return cannot be decided [TC-RTN-006]', async (status) => {
    const { id } = await received([['line-2', 1]], status);
    await expect(service.decide(id, [accept(id, 1, 1)], STAFF)).rejects.toMatchObject({ code: 'invalid_transition' });
    expect(refunds.rows).toEqual([]);
    expect(restocked).toEqual([]);
  });

  it('BR-RET-08: every item needs exactly one decision from 0 to the returned quantity [TC-RTN-007]', async () => {
    const { id } = await received([
      ['line-1', 2],
      ['line-2', 1],
    ]);
    for (const decisions of [
      [accept(id, 1, 1)],
      [accept(id, 1, 1), accept(id, 1, 1)],
      [accept(id, 1, 1), accept('other', 2, 1)],
      [accept(id, 1, 3), accept(id, 2, 1)],
      [accept(id, 1, -1), accept(id, 2, 1)],
    ]) {
      await expect(service.decide(id, decisions, STAFF)).rejects.toBeInstanceOf(InvalidInputError);
    }
    expect(returns.rows.get(id)).toMatchObject({ status: 'RECEIVED' });
  });

  it('BR-RET-08, BR-INV-08: only the accepted units chosen for restocking go back to stock [TC-RTN-008]', async () => {
    const { id } = await received([
      ['line-1', 2],
      ['line-2', 2],
    ]);

    await service.decide(id, [accept(id, 1, 1, false), accept(id, 2, 1, true)], STAFF);

    expect(restocked).toEqual([[{ orderId: 'order-1', returnId: id }, [{ variantId: 'variant-2', quantity: 1 }], STAFF]]);
    expect(refunds.rows).toMatchObject([{ returnId: id, reason: 'RETURN_ACCEPTED', amount: 200_099n, codCollectionId: 'cod-1' }]);
  });

  it('BR-RET-08: nothing accepted rejects the return, without stock or refund [TC-RTN-009]', async () => {
    const { id } = await received([['line-2', 2]]);
    await service.decide(id, [accept(id, 1, 0)], STAFF);
    expect(returns.rows.get(id)).toMatchObject({ status: 'REJECTED', items: [{ quantityAccepted: 0, restock: false, refundAmount: 0n }] });
    expect([restocked, refunds.rows]).toEqual([[], []]);
  });

  it('BR-RET-07: later returns continue from the units already accepted, not from the rejected ones [TC-RTN-010]', async () => {
    for (const accepted of [1, 0, 1, 1]) {
      const { id } = await received([['line-1', 1]]);
      await service.decide(id, [accept(id, 1, accepted)], STAFF);
    }
    expect(refunds.rows.map(({ amount }) => amount)).toEqual([99n, 100n, 100n]);
  });

  it('BR-RET-07: a refund of 0 still restocks, creates no refund and closes the return [TC-RTN-011]', async () => {
    const { id } = await received([['free', 1]]);
    await service.decide(id, [accept(id, 1, 1)], STAFF);
    expect(returns.rows.get(id)).toMatchObject({ status: 'ACCEPTED' });
    expect(restocked).toHaveLength(1);
    expect(refunds.rows).toEqual([]);
    expect(await returns.hasOpen('order-1')).toBe(false);
  });

  it.each([
    ['no money received', null],
    ['1 VND less received than the refund', 199_999n],
  ])('BR-REF-01, BR-REF-06: %s refuses the decision and creates no refund [TC-RTN-014]', async (_case, amountReceived) => {
    receipts.byOrder.clear();
    if (amountReceived) receipts.byOrder.set('order-1', { kind: 'PAYMENT', id: 'pay-1', orderId: 'order-1', amountReceived });
    const { id } = await received([['line-2', 1]]);
    await expect(service.decide(id, [accept(id, 1, 1)], STAFF)).rejects.toMatchObject({ code: 'refund_exceeds_received' });
    expect(refunds.rows).toEqual([]);
  });
});
