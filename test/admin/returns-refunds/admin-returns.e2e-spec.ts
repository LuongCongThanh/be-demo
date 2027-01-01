import { randomUUID } from 'node:crypto';
import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { FakeClock } from '#src/infrastructure/clock/testing/fake-clock.js';
import { PrismaService } from '#src/infrastructure/database/prisma.service.js';
import { CatalogFixtures } from '../../support/catalog-fixtures.js';
import { CodOrderFixtures } from '../../support/cod-order-fixtures.js';
import { createTestApp } from '../../support/create-test-app.js';
import { ReturnFixtures } from '../../support/return-fixtures.js';
import { TestAccounts, type TestAccount } from '../../support/test-accounts.js';

const WEEK = 7 * 24 * 60 * 60_000;

describe('Admin — returns (e2e)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let clock: FakeClock;
  let accounts: TestAccounts;
  let catalog: CatalogFixtures;
  let orders: CodOrderFixtures;
  let returns: ReturnFixtures;
  let staff: TestAccount;
  let buyer: TestAccount;
  let variantId: string;

  beforeAll(async () => {
    clock = new FakeClock();
    const created = await createTestApp({ clock });
    app = created.app;
    prisma = created.moduleFixture.get(PrismaService);
    accounts = new TestAccounts(app, created.moduleFixture, '@admin-returns.e2e-test.local');
    const admin = await accounts.create('ADMIN');
    staff = await accounts.create('STAFF');
    buyer = await accounts.create('CUSTOMER');
    catalog = new CatalogFixtures(app, prisma, admin.token, 'E2RT');
    orders = new CodOrderFixtures(app, prisma, '0999341');
    returns = new ReturnFixtures(app, prisma, orders, { staff: staff.token, buyer: buyer.token });
    variantId = await catalog.variant(await catalog.activeProduct(await catalog.category()), { price: 200_000, stock: 200 });
  });

  afterAll(async () => {
    await orders.cleanup();
    await catalog.cleanup();
    await accounts.cleanup();
    await app.close();
  });

  beforeEach(() => clock.set(new Date()));

  const body = (orderItemId: string, overrides: object = {}) => ({
    reason: 'DEFECTIVE',
    channel: 'HOTLINE',
    items: [{ orderItemId, quantity: 1 }],
    ...overrides,
  });
  const auditOf = async (entityId: string) =>
    (await prisma.auditLog.findMany({ where: { entityType: 'return', entityId }, orderBy: [{ createdAt: 'asc' }, { id: 'asc' }] })).map(
      ({ action, actorUserId, before, after }) => ({ action, actorUserId, before, after }),
    );
  const statusOf = async (orderId: string) => (await prisma.order.findUniqueOrThrow({ where: { id: orderId } })).status;

  describe('recording', () => {
    it('BR-RET-01, US-606 AC1: at exactly 7 x 24 hours the return is recorded with the server time, one second later it is 409 [TC-RTN-001]', async () => {
      const now = clock.now();
      const order = await returns.delivered(variantId, { deliveredAt: new Date(now.getTime() - WEEK) });
      const detail = await returns.call('get', `orders/${order.id}`).expect(200);
      expect(detail.body.items[0].id).toBe(order.itemId);

      const created = await returns.record(order);

      expect(created).toMatchObject({ orderId: order.id, status: 'RECORDED', requestedAt: now.toISOString(), refund: null });
      expect(created.items).toMatchObject([{ orderItemId: order.itemId, quantityReturned: 1, quantityAccepted: null, restock: null }]);
      expect((await returns.call('get', `orders/${order.id}/returns`).expect(200)).body).toEqual([created]);

      clock.advance(1_000);
      const late = await returns.call('post', `orders/${order.id}/returns`, body(order.itemId)).expect(409);
      expect(late.body).toMatchObject({ code: 'return_not_allowed' });
      expect(await prisma.return.count({ where: { orderId: order.id } })).toBe(1);
    });

    it('BR-RET-01, BR-RET-04: bad input is 400, no token 401, a Customer 403, an unknown order 404, not delivered or nothing left 409 [TC-RTN-002]', async () => {
      const order = await returns.delivered(variantId);
      const other = await returns.delivered(variantId);
      const path = `orders/${order.id}/returns`;
      for (const invalid of [
        body(order.itemId, { items: [] }),
        body(order.itemId, { items: [{ orderItemId: order.itemId, quantity: 0 }] }),
        body(order.itemId, {
          items: [
            { orderItemId: order.itemId, quantity: 1 },
            { orderItemId: order.itemId, quantity: 1 },
          ],
        }),
        body(other.itemId),
        body(order.itemId, { channel: 'EMAIL' }),
        body(order.itemId, { requestedAt: '2026-01-01T00:00:00.000Z' }),
      ]) {
        await returns.call('post', path, invalid).expect(400);
      }
      await returns.call('post', 'orders/not-a-uuid/returns', body(order.itemId)).expect(400);
      await returns.call('get', 'orders/not-a-uuid/returns').expect(400);
      for (const method of ['get', 'post'] as const) {
        await returns.call(method, path, body(order.itemId), null).expect(401);
        await returns.call(method, path, body(order.itemId), buyer.token).expect(403);
        await returns.call(method, `orders/${randomUUID()}/returns`, body(order.itemId)).expect(404);
      }
      const tooMany = body(order.itemId, { items: [{ orderItemId: order.itemId, quantity: 3 }] });
      expect((await returns.call('post', path, tooMany).expect(409)).body).toMatchObject({ code: 'return_quantity_exceeded' });
      for (const status of ['SHIPPING', 'COMPLETED', 'RETURNED_TO_SENDER'] as const) {
        await prisma.order.update({ where: { id: order.id }, data: { status } });
        expect((await returns.call('post', path, body(order.itemId)).expect(409)).body).toMatchObject({ code: 'return_not_allowed' });
      }
      expect(await prisma.return.count({ where: { orderId: order.id } })).toBe(0);
    });

    it('BR-RET-03, BR-RET-10, US-606 AC2, AC3: an item over 50% off is refused only for a change of mind; the reason is required [TC-RTN-003]', async () => {
      const deep = await returns.delivered(variantId, { quantity: 3, line: { listPrice: 200_000n, unitPrice: 99_999n } });
      const half = await returns.delivered(variantId, { line: { listPrice: 200_000n, unitPrice: 100_000n } });
      const post = (order: { id: string; itemId: string }, reason?: string) =>
        returns.call('post', `orders/${order.id}/returns`, body(order.itemId, { reason }));

      expect((await post(deep, 'CHANGED_MIND').expect(409)).body).toMatchObject({ code: 'return_reason_not_allowed' });
      await post(deep).expect(400);
      await post(deep, 'TOO_SMALL').expect(400);
      expect(await prisma.return.count({ where: { orderId: deep.id } })).toBe(0);

      await post(deep, 'DEFECTIVE').expect(201);
      await post(deep, 'WRONG_ITEM').expect(201);
      await post(half, 'CHANGED_MIND').expect(201);
    });
  });

  describe('PATCH /admin/returns/:id/reason', () => {
    it('BR-RET-06, BR-RET-10: the reason changes while recorded and received, each edit audited with old and new [TC-RTN-004]', async () => {
      const order = await returns.delivered(variantId);
      const { id } = await returns.record(order);
      const change = (reason: string) => returns.call('patch', `returns/${id}/reason`, { reason }).expect(200);

      expect((await change('CHANGED_MIND')).body).toMatchObject({ reason: 'CHANGED_MIND', returnShippingPaidBy: 'CUSTOMER' });
      await returns.call('post', `returns/${id}/receive`).expect(200);
      expect((await change('WRONG_ITEM')).body).toMatchObject({ reason: 'WRONG_ITEM', returnShippingPaidBy: 'SHOP', status: 'RECEIVED' });
      await change('WRONG_ITEM');

      const edits = (await auditOf(id)).filter(({ action }) => action === 'return.reason-update');
      expect(edits).toEqual([
        { action: 'return.reason-update', actorUserId: staff.id, before: { reason: 'DEFECTIVE' }, after: { reason: 'CHANGED_MIND' } },
        { action: 'return.reason-update', actorUserId: staff.id, before: { reason: 'CHANGED_MIND' }, after: { reason: 'WRONG_ITEM' } },
      ]);
    });

    it('BR-RET-03, BR-RET-10: to a change of mind with an item over 50% off, or once decided, is 409 and changes nothing [TC-RTN-005]', async () => {
      const order = await returns.delivered(variantId, { line: { listPrice: 200_000n, unitPrice: 99_999n } });
      const received = await returns.received(order);
      const patch = (reason: string, token?: string | null) => returns.call('patch', `returns/${received.id}/reason`, { reason }, token);

      expect((await patch('CHANGED_MIND').expect(409)).body).toMatchObject({ code: 'return_reason_not_allowed' });
      await patch('UNKNOWN').expect(400);
      await patch('WRONG_ITEM', null).expect(401);
      await patch('WRONG_ITEM', buyer.token).expect(403);
      await returns.call('patch', `returns/${randomUUID()}/reason`, { reason: 'WRONG_ITEM' }).expect(404);
      await returns.decide(received, 0).expect(200);
      expect((await patch('WRONG_ITEM').expect(409)).body).toMatchObject({ code: 'invalid_transition' });

      expect((await prisma.return.findUniqueOrThrow({ where: { id: received.id } })).reason).toBe('DEFECTIVE');
      expect((await auditOf(received.id)).map(({ action }) => action)).not.toContain('return.reason-update');
    });
  });

  describe('receiving and deciding', () => {
    it('business/05 §4.4: recorded → received → accepted, with no step skipped or undone; the order stays delivered [TC-RTN-006]', async () => {
      const order = await returns.delivered(variantId);
      const recorded = await returns.record(order);
      const receive = (id = recorded.id, token?: string | null) => returns.call('post', `returns/${id}/receive`, {}, token);

      expect((await returns.decide(recorded, 1).expect(409)).body).toMatchObject({ code: 'invalid_transition' });
      await receive('not-a-uuid').expect(400);
      await receive(recorded.id, null).expect(401);
      await receive(recorded.id, buyer.token).expect(403);
      await receive(randomUUID()).expect(404);

      expect((await receive().expect(200)).body).toMatchObject({ status: 'RECEIVED', receivedAt: clock.now().toISOString() });
      expect((await receive().expect(409)).body).toMatchObject({ code: 'invalid_transition' });
      expect((await returns.decide(recorded, 1).expect(200)).body).toMatchObject({ status: 'ACCEPTED', decidedAt: clock.now().toISOString() });
      await returns.decide(recorded, 1).expect(409);
      await receive().expect(409);

      expect(await statusOf(order.id)).toBe('DELIVERED');
      expect(await prisma.orderStatusHistory.count({ where: { orderId: order.id } })).toBe(0);
      expect(await prisma.return.findUniqueOrThrow({ where: { id: recorded.id } })).toMatchObject({
        createdById: staff.id,
        receivedById: staff.id,
        decidedById: staff.id,
      });
      expect((await auditOf(recorded.id)).map(({ action }) => action)).toEqual(['return.create', 'return.receive', 'return.decide']);
    });

    it('BR-RET-08, US-606 AC5: receiving keeps stock, and a decision that does not fit the lines is 400 [TC-RTN-007]', async () => {
      const order = await returns.delivered(variantId);
      const before = await returns.stockOf(variantId);
      const received = await returns.received(order, 2);
      expect(await returns.stockOf(variantId)).toBe(before);

      const returnItemId = received.items[0].id;
      const decide = (items: object[], token?: string | null, id = received.id) => returns.call('post', `returns/${id}/decide`, { items }, token);
      const valid = { returnItemId, quantityAccepted: 1, restock: true };
      for (const items of [
        [],
        [{ returnItemId, quantityAccepted: 1 }],
        [{ ...valid, quantityAccepted: 3 }],
        [{ ...valid, quantityAccepted: -1 }],
        [{ ...valid, returnItemId: randomUUID() }],
        [valid, valid],
      ]) {
        await decide(items).expect(400);
      }
      await decide([valid], null).expect(401);
      await decide([valid], buyer.token).expect(403);
      await decide([valid], staff.token, randomUUID()).expect(404);
      expect(await prisma.return.findUniqueOrThrow({ where: { id: received.id } })).toMatchObject({ status: 'RECEIVED', decidedAt: null });
      expect(await returns.stockOf(variantId)).toBe(before);
    });

    it('BR-INV-08, BR-RET-08, BR-RET-09: only the accepted and restocked quantity returns to stock; notes change no stock [TC-RTN-008]', async () => {
      const order = await returns.delivered(variantId, { quantity: 5 });
      const before = await returns.stockOf(variantId);

      const partly = (await returns.decide(await returns.received(order, 3), 2, true).expect(200)).body;
      expect(partly).toMatchObject({ status: 'ACCEPTED', items: [{ quantityReturned: 3, quantityAccepted: 2, restock: true }] });
      expect(await returns.stockOf(variantId)).toBe(before + 2);
      await returns.decide(await returns.received(order, 1), 1, false).expect(200);
      expect(await returns.stockOf(variantId)).toBe(before + 2);

      expect(await prisma.inventoryMovement.findMany({ where: { orderId: order.id, type: 'RETURN_RESTOCK' } })).toMatchObject([
        { returnId: partly.id, variantId, actorUserId: staff.id, quantityDelta: 2, beforeQuantity: before, afterQuantity: before + 2 },
      ]);

      const notes = (id: string, text: unknown, token?: string | null) => returns.call('patch', `returns/${id}/notes`, { notes: text }, token);
      expect((await notes(partly.id, ' Gửi lại 1 áo ').expect(200)).body).toMatchObject({ notes: 'Gửi lại 1 áo', status: 'ACCEPTED' });
      await notes(partly.id, '  ').expect(400);
      await notes(partly.id, 'x', null).expect(401);
      await notes(partly.id, 'x', buyer.token).expect(403);
      await notes(randomUUID(), 'x').expect(404);
      expect((await auditOf(partly.id)).at(-1)).toMatchObject({ before: { notes: null }, after: { notes: 'Gửi lại 1 áo' } });
      expect(await returns.stockOf(variantId)).toBe(before + 2);
    });

    it('BR-RET-08, US-606 AC7: nothing accepted rejects the return without stock or refund; the units can be returned again [TC-RTN-009]', async () => {
      const order = await returns.delivered(variantId, { quantity: 1 });
      const before = await returns.stockOf(variantId);

      const rejected = (await returns.decide(await returns.received(order), 0).expect(200)).body;

      expect(rejected).toMatchObject({ status: 'REJECTED', refund: null, items: [{ quantityAccepted: 0, restock: false, refundAmount: 0 }] });
      expect(await returns.stockOf(variantId)).toBe(before);
      expect(await prisma.refund.count({ where: { orderId: order.id } })).toBe(0);
      await returns.record(order);
    });

    it('BR-RET-06, BR-RET-07: units returned one by one refund 99, 100, 100 and never the shipping fee, whoever pays the return [TC-RTN-010]', async () => {
      const line = { listPrice: 100n, unitPrice: 100n, voucherDiscount: 1n };
      const order = await returns.delivered(variantId, { quantity: 3, line });
      const amounts: number[] = [];
      for (const reason of ['CHANGED_MIND', 'DEFECTIVE', 'WRONG_ITEM']) {
        const decided = (await returns.decide(await returns.received(order, 1, reason), 1).expect(200)).body;
        expect(decided.items[0].refundAmount).toBe(decided.refund.amount);
        amounts.push(decided.refund.amount);
      }
      expect(amounts).toEqual([99, 100, 100]);

      const example = await returns.delivered(variantId, { quantity: 3, line: { voucherDiscount: 60_000n } });
      expect((await returns.accepted(example)).refund).toMatchObject({ amount: 180_000, status: 'REQUESTED' });
    });

    it('BR-RET-07: a refund of 0 VND still restocks but creates no refund [TC-RTN-011]', async () => {
      const order = await returns.delivered(variantId, { quantity: 2, line: { listPrice: 1n, unitPrice: 1n, voucherDiscount: 1n } });
      const before = await returns.stockOf(variantId);
      expect(await returns.accepted(order)).toMatchObject({ status: 'ACCEPTED', refund: null, items: [{ refundAmount: 0 }] });
      expect(await returns.stockOf(variantId)).toBe(before + 1);
      expect(await prisma.refund.count({ where: { orderId: order.id } })).toBe(0);
    });

    it('BR-RET-04, BR-RET-05: an exchange is a return and nothing more: no new order, no exchange route, no buyer route [TC-RTN-018]', async () => {
      const order = await returns.delivered(variantId);
      const countOrders = () => prisma.order.count({ where: { userId: buyer.id } });
      const before = await countOrders();

      await returns.decide(await returns.received(order, 1, 'WRONG_ITEM'), 1).expect(200);

      expect(await countOrders()).toBe(before);
      await returns.call('post', `orders/${order.id}/exchange`).expect(404);
      const asBuyer = { Authorization: `Bearer ${buyer.token}` };
      await request(app.getHttpServer()).post(`/api/v1/orders/${order.orderNumber}/returns`).set(asBuyer).send(body(order.itemId)).expect(404);
    });
  });
});
