import { randomUUID } from 'node:crypto';
import { INestApplication } from '@nestjs/common';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { PrismaService } from '#src/infrastructure/database/prisma.service.js';
import { ReturnsRefundsService } from '#src/modules/returns-refunds/services/returns-refunds.service.js';
import { CatalogFixtures } from '../../support/catalog-fixtures.js';
import { CodOrderFixtures } from '../../support/cod-order-fixtures.js';
import { createTestApp } from '../../support/create-test-app.js';
import { ReturnFixtures } from '../../support/return-fixtures.js';
import { TestAccounts, type TestAccount } from '../../support/test-accounts.js';

describe('Admin — refunds (e2e)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let refundsOfModule: ReturnsRefundsService;
  let accounts: TestAccounts;
  let catalog: CatalogFixtures;
  let orders: CodOrderFixtures;
  let returns: ReturnFixtures;
  let staff: TestAccount;
  let buyer: TestAccount;
  let variantId: string;

  beforeAll(async () => {
    const created = await createTestApp();
    app = created.app;
    prisma = created.moduleFixture.get(PrismaService);
    refundsOfModule = created.moduleFixture.get(ReturnsRefundsService);
    accounts = new TestAccounts(app, created.moduleFixture, '@admin-refunds.e2e-test.local');
    const admin = await accounts.create('ADMIN');
    staff = await accounts.create('STAFF');
    buyer = await accounts.create('CUSTOMER');
    catalog = new CatalogFixtures(app, prisma, admin.token, 'E2RF');
    orders = new CodOrderFixtures(app, prisma, '0999342');
    returns = new ReturnFixtures(app, prisma, orders, { staff: staff.token, buyer: buyer.token });
    variantId = await catalog.variant(await catalog.activeProduct(await catalog.category()), { price: 200_000, stock: 200 });
  });

  afterAll(async () => {
    await orders.cleanup();
    await catalog.cleanup();
    await accounts.cleanup();
    await app.close();
  });

  const PAST = '2027-01-01T00:00:00.000Z';
  const record = (id: string, body: object, token?: string | null) =>
    returns.call('post', `refunds/${id}/record`, { refundedAt: PAST, ...body }, token);
  const refundsOf = (orderId: string) => prisma.refund.findMany({ where: { orderId }, orderBy: { createdAt: 'asc' } });

  it('BR-REF-01, BR-REF-03, US-605, US-608: the list shows the gateway payment to refund; recording stores reference, date and actor [TC-RTN-012]', async () => {
    const order = await returns.delivered(variantId, { paidOnline: 430_000n });
    const { refund } = await returns.accepted(order);
    const payment = await prisma.payment.findUniqueOrThrow({ where: { id: order.paymentId! } });
    const list = async (query: string) =>
      (await returns.call('get', `refunds?limit=100&${query}`).expect(200)).body.data.filter((row: { orderId: string }) => row.orderId === order.id);

    expect(await list('status=REQUESTED&reason=RETURN_ACCEPTED')).toMatchObject([
      { id: refund.id, orderNumber: order.orderNumber, amount: 200_000, gateway: 'VNPAY', gatewayTxnRef: payment.gatewayTxnRef, refundedAt: null },
    ]);
    expect(await list('status=REFUNDED')).toEqual([]);
    expect(await list('reason=UNEXPECTED_PAYMENT')).toEqual([]);

    const recorded = (await record(refund.id, { gatewayRefundRef: ' VNP-1 ' }).expect(200)).body;

    expect(recorded).toMatchObject({ status: 'REFUNDED', gatewayRefundRef: 'VNP-1', refundedAt: PAST, bankTransferRef: null });
    expect(await refundsOf(order.id)).toMatchObject([{ paymentId: order.paymentId, recordedById: staff.id, gatewayRefundRef: 'VNP-1' }]);
    expect((await returns.call('get', `orders/${order.id}/returns`)).body[0].refund).toMatchObject({ status: 'REFUNDED' });
    expect(await prisma.auditLog.findMany({ where: { entityType: 'refund', entityId: refund.id } })).toMatchObject([
      { action: 'refund.record', actorUserId: staff.id, before: { status: 'REQUESTED' }, after: { status: 'REFUNDED', amount: 200_000 } },
    ]);
  });

  it('BR-REF-03: no reference or date, a future date or a COD reference is 400; 401, 403, 404; recording again is 409 [TC-RTN-013]', async () => {
    const order = await returns.delivered(variantId, { paidOnline: 430_000n });
    const { refund } = await returns.accepted(order);
    const valid = { gatewayRefundRef: 'VNP-2' };
    for (const body of [
      {},
      { gatewayRefundRef: '  ' },
      { ...valid, refundedAt: undefined },
      { ...valid, refundedAt: 'yesterday' },
      { ...valid, refundedAt: new Date(Date.now() + 3_600_000).toISOString() },
      { bankTransferRef: 'FT-1', receivingAccountLast4: '6789' },
      { ...valid, amount: 1 },
    ]) {
      await record(refund.id, body).expect(400);
    }
    await record('not-a-uuid', valid).expect(400);
    await record(refund.id, valid, null).expect(401);
    await record(refund.id, valid, buyer.token).expect(403);
    await record(randomUUID(), valid).expect(404);
    await returns.call('get', 'refunds?status=UNKNOWN').expect(400);
    await returns.call('get', 'refunds', {}, null).expect(401);
    await returns.call('get', 'refunds', {}, buyer.token).expect(403);
    expect(await refundsOf(order.id)).toMatchObject([{ status: 'REQUESTED', gatewayRefundRef: null }]);

    await record(refund.id, valid).expect(200);
    const stock = await returns.stockOf(variantId);
    expect((await record(refund.id, { gatewayRefundRef: 'VNP-3' }).expect(409)).body).toMatchObject({ code: 'refund_already_recorded' });
    expect(await refundsOf(order.id)).toMatchObject([{ status: 'REFUNDED', gatewayRefundRef: 'VNP-2' }]);
    expect(await returns.stockOf(variantId)).toBe(stock);
  });

  it('BR-REF-01, BR-REF-02, BR-REF-05: each origin refunds its own payment once: the whole total, or what that payment received [TC-RTN-015]', async () => {
    const cancelled = await returns.delivered(variantId, { paidOnline: 1n });
    const { total } = await prisma.order.findUniqueOrThrow({ where: { id: cancelled.id } });
    await prisma.payment.update({ where: { id: cancelled.paymentId! }, data: { amountRequested: total, amountCaptured: total } });
    const extraPayment = await returns.payment(cancelled.id, 77_000n);
    const returned = await returns.delivered(variantId, { paidOnline: total });

    for (let attempt = 0; attempt < 2; attempt++) {
      await refundsOfModule.requestFullRefund(cancelled.id, 'ORDER_CANCELLED');
      await refundsOfModule.requestPaymentRefund(extraPayment, 'UNEXPECTED_PAYMENT');
      await refundsOfModule.requestFullRefund(returned.id, 'RETURNED_TO_SENDER');
    }

    expect(await refundsOf(cancelled.id)).toMatchObject([
      { paymentId: cancelled.paymentId, reason: 'ORDER_CANCELLED', amount: total, returnId: null },
      { paymentId: extraPayment, reason: 'UNEXPECTED_PAYMENT', amount: 77_000n, returnId: null },
    ]);
    expect(await refundsOf(returned.id)).toMatchObject([{ paymentId: returned.paymentId, reason: 'RETURNED_TO_SENDER', amount: total }]);

    // BR-PAY-04: Thanh toán nhận sai số tiền không ở SUCCEEDED nhưng vẫn phải hoàn đúng số đã nhận.
    const mismatched = await returns.payment(returned.id, 12_345n);
    await prisma.payment.update({ where: { id: mismatched }, data: { status: 'FAILED', amountRequested: total } });
    await refundsOfModule.requestPaymentRefund(mismatched, 'AMOUNT_MISMATCH');
    expect((await refundsOf(returned.id)).at(-1)).toMatchObject({ paymentId: mismatched, reason: 'AMOUNT_MISMATCH', amount: 12_345n });
  });

  it('BR-REF-04, US-605 AC2: a COD refund takes a transfer reference and exactly 4 digits, never the full account [TC-RTN-016]', async () => {
    const order = await returns.delivered(variantId);
    const { refund } = await returns.accepted(order);
    const valid = { bankTransferRef: 'FT-9', receivingAccountLast4: '6789' };
    for (const body of [
      { bankTransferRef: 'FT-9' },
      { receivingAccountLast4: '6789' },
      { ...valid, receivingAccountLast4: '678' },
      { ...valid, receivingAccountLast4: '67890' },
      { ...valid, receivingAccountLast4: '67a9' },
      { ...valid, receivingAccount: '0123456789' },
      { ...valid, accountNumber: '0123456789' },
      { gatewayRefundRef: 'VNP-1' },
    ]) {
      await record(refund.id, body).expect(400);
    }

    expect((await record(refund.id, valid).expect(200)).body).toMatchObject({ ...valid, status: 'REFUNDED', gateway: null, gatewayTxnRef: null });
    const collection = await prisma.codCollection.findUniqueOrThrow({ where: { orderId: order.id } });
    expect(await refundsOf(order.id)).toMatchObject([{ codCollectionId: collection.id, paymentId: null }]);
  });

  it('BR-REF-06: a COD return that would refund more than was collected is 409 and changes nothing [TC-RTN-016]', async () => {
    const order = await returns.delivered(variantId);
    await prisma.codCollection.update({ where: { orderId: order.id }, data: { amount: 399_999n } });
    await returns.accepted(order);
    const received = await returns.received(order);
    const stock = await returns.stockOf(variantId);

    expect((await returns.decide(received, 1).expect(409)).body).toMatchObject({ code: 'refund_exceeds_received' });

    expect(await returns.stockOf(variantId)).toBe(stock);
    expect(await prisma.return.findUniqueOrThrow({ where: { id: received.id } })).toMatchObject({ status: 'RECEIVED' });
    expect(await refundsOf(order.id)).toHaveLength(1);
  });

  it('BR-REF-04: cancelling a COD order before delivery creates no refund [TC-RTN-016]', async () => {
    const { id } = await orders.place(buyer.token, [{ variantId, quantity: 1 }]);
    await returns.call('post', `orders/${id}/cancel`, { reason: 'Khách đổi ý' }).expect(200);
    expect(await refundsOfModule.requestFullRefund(id, 'ORDER_CANCELLED')).toBeNull();
    expect(await refundsOf(id)).toEqual([]);
  });
});
