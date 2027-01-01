import { INestApplication } from '@nestjs/common';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { FakeClock } from '#src/infrastructure/clock/testing/fake-clock.js';
import { PrismaService } from '#src/infrastructure/database/prisma.service.js';
import { OrderCompletionService } from '#src/modules/checkout/services/order-completion.service.js';
import { ReturnsRefundsService } from '#src/modules/returns-refunds/services/returns-refunds.service.js';
import { CatalogFixtures } from '../support/catalog-fixtures.js';
import { CodOrderFixtures } from '../support/cod-order-fixtures.js';
import { createTestApp } from '../support/create-test-app.js';
import { createTestWorker, type TestWorker } from '../support/create-test-worker.js';
import { waitForLockWait } from '../support/lock-wait.js';
import { ReturnFixtures } from '../support/return-fixtures.js';
import { TestAccounts } from '../support/test-accounts.js';

const WEEK = 7 * 24 * 60 * 60_000;
// Giờ giả ở năm 2025: job T13 quét mọi đơn của DB test, nên không được chạm đơn DELIVERED của spec khác.
const DELIVERED_AT = new Date('2025-05-01T00:00:00.000Z');

describe('Returns and refunds: completion guard and races (e2e)', () => {
  let app: INestApplication;
  let worker: TestWorker;
  let clock: FakeClock;
  let prisma: PrismaService;
  let refundsOfModule: ReturnsRefundsService;
  let accounts: TestAccounts;
  let catalog: CatalogFixtures;
  let orders: CodOrderFixtures;
  let returns: ReturnFixtures;
  let variantId: string;

  beforeAll(async () => {
    clock = new FakeClock();
    const created = await createTestApp({ clock });
    app = created.app;
    prisma = created.moduleFixture.get(PrismaService);
    refundsOfModule = created.moduleFixture.get(ReturnsRefundsService);
    worker = await createTestWorker({ clock });
    accounts = new TestAccounts(app, created.moduleFixture, '@returns-refunds.e2e-test.local');
    const admin = await accounts.create('ADMIN');
    const staff = await accounts.create('STAFF');
    const buyer = await accounts.create('CUSTOMER');
    catalog = new CatalogFixtures(app, prisma, admin.token, 'E2RR');
    orders = new CodOrderFixtures(app, prisma, '0999344');
    returns = new ReturnFixtures(app, prisma, orders, { staff: staff.token, buyer: buyer.token });
    variantId = await catalog.variant(await catalog.activeProduct(await catalog.category()), { price: 200_000, stock: 200 });
  });

  afterAll(async () => {
    await orders.cleanup();
    await catalog.cleanup();
    await accounts.cleanup();
    await worker.close();
    await app.close();
  });

  const statusAfterJob = async (orderId: string) => {
    await worker.moduleRef.get(OrderCompletionService).completeDue();
    return (await prisma.order.findUniqueOrThrow({ where: { id: orderId } })).status;
  };
  const refundsOf = (orderId: string) => prisma.refund.findMany({ where: { orderId } });

  it('T13, business/05 §4.4: past 7 days the order waits while a return is recorded, received or still owes a refund [TC-RTN-019]', async () => {
    const order = await returns.delivered(variantId, { deliveredAt: DELIVERED_AT });
    clock.set(DELIVERED_AT);
    const recorded = await returns.record(order);
    clock.set(new Date(DELIVERED_AT.getTime() + 2 * WEEK));

    expect(await statusAfterJob(order.id)).toBe('DELIVERED');
    await returns.call('post', `returns/${recorded.id}/receive`).expect(200);
    expect(await statusAfterJob(order.id)).toBe('DELIVERED');
    const { refund } = (await returns.decide(recorded, 1).expect(200)).body;
    expect(await statusAfterJob(order.id)).toBe('DELIVERED');
    const transfer = { bankTransferRef: 'FT-1', receivingAccountLast4: '6789', refundedAt: DELIVERED_AT.toISOString() };
    await returns.call('post', `refunds/${refund.id}/record`, transfer).expect(200);
    expect(await statusAfterJob(order.id)).toBe('COMPLETED');
  });

  it('T13, BR-RET-07: a rejected return, or one that refunds 0 VND, does not hold the order [TC-RTN-019]', async () => {
    const rejected = await returns.delivered(variantId, { deliveredAt: DELIVERED_AT });
    const free = await returns.delivered(variantId, { deliveredAt: DELIVERED_AT, line: { listPrice: 1n, unitPrice: 1n, voucherDiscount: 1n } });
    clock.set(DELIVERED_AT);
    await returns.decide(await returns.received(rejected), 0).expect(200);
    await returns.accepted(free);
    clock.set(new Date(DELIVERED_AT.getTime() + WEEK));

    expect(await statusAfterJob(rejected.id)).toBe('COMPLETED');
    expect(await statusAfterJob(free.id)).toBe('COMPLETED');
  });

  it('BR-REF-06, BR-RET-08: concurrent decisions of one return restock and refund once [TC-RTN-014]', async () => {
    clock.set(new Date());
    const order = await returns.delivered(variantId);
    const received = await returns.received(order);
    const before = await returns.stockOf(variantId);

    const responses = await Promise.all([1, 2, 3, 4].map(() => returns.decide(received, 1)));

    expect(responses.map(({ status }) => status).sort()).toEqual([200, 409, 409, 409]);
    expect(await returns.stockOf(variantId)).toBe(before + 1);
    expect(await refundsOf(order.id)).toHaveLength(1);
  });

  it('BR-RET-07, BR-RET-08: two returns decided at once do not share the accepted count; together they refund what was paid [TC-RTN-014]', async () => {
    const order = await returns.delivered(variantId, { quantity: 3, line: { listPrice: 100n, unitPrice: 100n, voucherDiscount: 1n } });
    const received = [await returns.received(order), await returns.received(order), await returns.received(order)];

    const responses = await Promise.all(received.map((record) => returns.decide(record, 1)));

    expect(responses.map(({ status }) => status)).toEqual([200, 200, 200]);
    expect((await refundsOf(order.id)).map(({ amount }) => Number(amount)).sort((a, b) => a - b)).toEqual([99, 100, 100]);
  });

  it('BR-RET-08: concurrent returns of the last unit record one [TC-RTN-014]', async () => {
    const order = await returns.delivered(variantId, { quantity: 1 });
    const body = { reason: 'DEFECTIVE', channel: 'ZALO', items: [{ orderItemId: order.itemId, quantity: 1 }] };
    const responses = await Promise.all([1, 2, 3].map(() => returns.call('post', `orders/${order.id}/returns`, body)));
    expect(responses.map(({ status }) => status).sort()).toEqual([201, 409, 409]);
  });

  it('BR-REF-06: concurrent refund requests on one payment create one, and different reasons never exceed what it received [TC-RTN-014]', async () => {
    const order = await returns.delivered(variantId, { paidOnline: 1n });
    const { total } = await prisma.order.findUniqueOrThrow({ where: { id: order.id } });
    await prisma.payment.update({ where: { id: order.paymentId! }, data: { amountRequested: total, amountCaptured: total } });

    const same = await Promise.all([1, 2, 3, 4].map(() => refundsOfModule.requestFullRefund(order.id, 'ORDER_CANCELLED')));
    expect(new Set(same).size).toBe(1);

    const other = await returns.delivered(variantId, { paidOnline: total });
    const results = await Promise.allSettled([
      refundsOfModule.requestFullRefund(other.id, 'ORDER_CANCELLED'),
      refundsOfModule.requestFullRefund(other.id, 'RETURNED_TO_SENDER'),
      refundsOfModule.requestPaymentRefund(other.paymentId!, 'UNEXPECTED_PAYMENT'),
    ]);
    expect(results.filter(({ status }) => status === 'fulfilled')).toHaveLength(1);
    expect(await refundsOf(other.id)).toMatchObject([{ amount: total }]);
  });

  it('BR-RET-10: a reason edit that waits for a decision sees the decided return and is refused [TC-RTN-014]', async () => {
    const received = await returns.received(await returns.delivered(variantId));
    let edit!: Promise<{ status: number }>;
    await prisma.$transaction(async (tx) => {
      await tx.return.update({ where: { id: received.id }, data: { status: 'REJECTED' } });
      edit = returns.call('patch', `returns/${received.id}/reason`, { reason: 'WRONG_ITEM' }).then((res) => res);
      await waitForLockWait(prisma);
    });
    expect((await edit).status).toBe(409);
    expect((await prisma.return.findUniqueOrThrow({ where: { id: received.id } })).reason).toBe('DEFECTIVE');
  });

  it('T13, BR-RET-01: a return and the completion job on one order wait for each other, so only the first one wins [TC-RTN-019]', async () => {
    const completedFirst = await returns.delivered(variantId, { deliveredAt: DELIVERED_AT });
    const returnedFirst = await returns.delivered(variantId, { deliveredAt: DELIVERED_AT });
    clock.set(new Date(DELIVERED_AT.getTime() + WEEK));
    const body = { reason: 'DEFECTIVE', channel: 'ZALO', items: [{ orderItemId: completedFirst.itemId, quantity: 1 }] };

    let request!: Promise<{ status: number }>;
    await prisma.$transaction(async (tx) => {
      await tx.order.update({ where: { id: completedFirst.id }, data: { status: 'COMPLETED' } });
      request = returns.call('post', `orders/${completedFirst.id}/returns`, body).then((res) => res);
      await waitForLockWait(prisma);
    });
    expect((await request).status).toBe(409);

    let job!: Promise<string>;
    await prisma.$transaction(async (tx) => {
      const { userId } = await tx.order.findUniqueOrThrow({ where: { id: returnedFirst.id } });
      await tx.$queryRaw`SELECT id FROM orders WHERE id = ${returnedFirst.id}::uuid FOR UPDATE`;
      await tx.return.create({ data: { orderId: returnedFirst.id, channel: 'ZALO', reason: 'DEFECTIVE', createdById: userId! } });
      job = statusAfterJob(returnedFirst.id);
      await waitForLockWait(prisma);
    });
    expect(await job).toBe('DELIVERED');
  });

  it('BR-REF-06: a decision and a payment refund on one order lock in the same order, without a deadlock [TC-RTN-014]', async () => {
    clock.set(new Date());
    const order = await returns.delivered(variantId, { paidOnline: 1_000_000n });
    const received = await returns.received(order);

    let refund!: Promise<string>;
    let decision!: Promise<{ status: number; body: { code?: string } }>;
    await prisma.$transaction(async (tx) => {
      // Giữ Thanh toán để cả hai phải đợi. Nếu Hoàn tiền không khoá đơn trước, nó sẽ giữ Thanh toán và đợi đơn, còn quyết
      // định giữ đơn và đợi Thanh toán.
      await tx.$queryRaw`SELECT id FROM payments WHERE id = ${order.paymentId!}::uuid FOR UPDATE`;
      refund = refundsOfModule.requestPaymentRefund(order.paymentId!, 'UNEXPECTED_PAYMENT');
      await waitForLockWait(prisma, 1);
      decision = returns.decide(received, 1).then((res) => res);
      await waitForLockWait(prisma, 2);
    });

    expect(await refund).toEqual(expect.any(String));
    expect(await decision).toMatchObject({ status: 409, body: { code: 'refund_exceeds_received' } });
  });

  it('BR-REF-03: concurrent recordings of one refund keep one reference [TC-RTN-014]', async () => {
    const order = await returns.delivered(variantId);
    const { refund } = await returns.accepted(order);
    const responses = await Promise.all(
      ['FT-A', 'FT-B', 'FT-C'].map((bankTransferRef) =>
        returns.call('post', `refunds/${refund.id}/record`, {
          bankTransferRef,
          receivingAccountLast4: '6789',
          refundedAt: DELIVERED_AT.toISOString(),
        }),
      ),
    );
    expect(responses.map(({ status }) => status).sort()).toEqual([200, 409, 409]);
    const winner = responses.find(({ status }) => status === 200)!.body;
    expect(await refundsOf(order.id)).toMatchObject([{ bankTransferRef: winner.bankTransferRef }]);
    expect(await prisma.auditLog.count({ where: { entityId: refund.id, action: 'refund.record' } })).toBe(1);
  });
});
