import { randomUUID } from 'node:crypto';
import { INestApplication } from '@nestjs/common';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { GoodsAtCancel, OrderStatus } from '#src/generated/prisma/enums.js';
import { PrismaService } from '#src/infrastructure/database/prisma.service.js';
import { CatalogFixtures } from '../../support/catalog-fixtures.js';
import { CodOrderFixtures } from '../../support/cod-order-fixtures.js';
import { createTestApp } from '../../support/create-test-app.js';
import { ReturnFixtures } from '../../support/return-fixtures.js';
import { TestAccounts, type TestAccount } from '../../support/test-accounts.js';

describe('Admin — goods awaiting restock (e2e)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let accounts: TestAccounts;
  let catalog: CatalogFixtures;
  let orders: CodOrderFixtures;
  let fixtures: ReturnFixtures;
  let staff: TestAccount;
  let buyer: TestAccount;
  let variantId: string;

  beforeAll(async () => {
    const created = await createTestApp();
    app = created.app;
    prisma = created.moduleFixture.get(PrismaService);
    accounts = new TestAccounts(app, created.moduleFixture, '@admin-order-restock.e2e-test.local');
    const admin = await accounts.create('ADMIN');
    staff = await accounts.create('STAFF');
    buyer = await accounts.create('CUSTOMER');
    catalog = new CatalogFixtures(app, prisma, admin.token, 'E2RS');
    orders = new CodOrderFixtures(app, prisma, '0999343');
    fixtures = new ReturnFixtures(app, prisma, orders, { staff: staff.token, buyer: buyer.token });
    variantId = await catalog.variant(await catalog.activeProduct(await catalog.category()), { stock: 100 });
  });

  afterAll(async () => {
    await orders.cleanup();
    await catalog.cleanup();
    await accounts.cleanup();
    await app.close();
  });

  async function order(status: OrderStatus, goodsAtCancel: GoodsAtCancel | null = null) {
    const { id, orderNumber } = await orders.place(buyer.token, [{ variantId, quantity: 2 }]);
    await prisma.awaitingDispatchItem.deleteMany({ where: { orderId: id } });
    await prisma.order.update({ where: { id }, data: { status, goodsAtCancel } });
    return { id, orderNumber };
  }
  const waiting = async (query = '') =>
    (await fixtures.call('get', `orders?awaitingRestock=true&customerId=${buyer.id}${query}`).expect(200)).body.data.map(
      ({ id }: { id: string }) => id,
    );
  const restock = (id: string, token?: string | null) => fixtures.call('post', `orders/${id}/restock`, {}, token);

  it('BR-INV-08, US-607: returned orders and T14 orders that never left are listed and restocked; lost, damaged and early cancels are not [TC-RTN-020]', async () => {
    const returned = await order('RETURNED_TO_SENDER');
    const neverLeft = await order('CANCELLED', 'NOT_LEFT_WAREHOUSE');
    const lost = await order('CANCELLED', 'LOST_OR_DAMAGED');
    const early = await order('CANCELLED');
    const delivered = await order('DELIVERED');
    const before = await fixtures.stockOf(variantId);

    expect(await waiting()).toEqual([neverLeft.id, returned.id]);
    expect(await waiting(`&q=${returned.orderNumber}`)).toEqual([returned.id]);
    expect(await waiting(`&q=${lost.orderNumber}`)).toEqual([]);
    for (const { id } of [lost, early, delivered]) {
      expect((await restock(id).expect(409)).body).toMatchObject({ code: 'restock_not_awaited' });
    }
    expect((await fixtures.call('get', `orders/${returned.id}`)).body).toMatchObject({ awaitingRestock: true, restockedAt: null });

    expect((await restock(returned.id).expect(200)).body).toMatchObject({
      status: 'RETURNED_TO_SENDER',
      awaitingRestock: false,
      restockedAt: expect.any(String),
    });
    expect((await restock(neverLeft.id).expect(200)).body).toMatchObject({ status: 'CANCELLED', awaitingRestock: false });

    expect(await waiting()).toEqual([]);
    expect(await fixtures.stockOf(variantId)).toBe(before + 4);
    expect(await prisma.inventoryMovement.findMany({ where: { orderId: returned.id, type: 'RETURN_TO_SENDER' } })).toMatchObject([
      { variantId, quantityDelta: 2, actorUserId: staff.id, returnId: null },
    ]);
    expect(await prisma.auditLog.findMany({ where: { entityId: returned.id, action: 'order.restock' } })).toMatchObject([{ actorUserId: staff.id }]);
  });

  it('US-607 AC2: repeated and concurrent confirmations add the goods once; 400, 401, 403, 404 add nothing [TC-RTN-021]', async () => {
    const { id } = await order('RETURNED_TO_SENDER');
    const before = await fixtures.stockOf(variantId);
    await restock('not-a-uuid').expect(400);
    await restock(id, null).expect(401);
    await restock(id, buyer.token).expect(403);
    await restock(randomUUID()).expect(404);
    await fixtures.call('get', 'orders?awaitingRestock=maybe').expect(400);
    expect(await fixtures.stockOf(variantId)).toBe(before);

    const responses = await Promise.all([restock(id), restock(id), restock(id)]);

    expect(responses.map(({ status }) => status).sort()).toEqual([200, 409, 409]);
    expect(await fixtures.stockOf(variantId)).toBe(before + 2);
    expect(await prisma.inventoryMovement.count({ where: { orderId: id, type: 'RETURN_TO_SENDER' } })).toBe(1);
  });

  it('US-607, business/05 §4.7: goods GHN refused to give back wait until Staff resolves the shipment exception [TC-RTN-021]', async () => {
    const { id } = await order('CANCELLED', 'NOT_LEFT_WAREHOUSE');
    const flag = await prisma.orderFlag.create({ data: { orderId: id, type: 'SHIPMENT_EXCEPTION', details: { reason: 'ghn_cancel_refused' } } });
    const before = await fixtures.stockOf(variantId);

    expect((await restock(id).expect(409)).body).toMatchObject({ code: 'shipment_exception_open' });
    expect(await fixtures.stockOf(variantId)).toBe(before);

    await fixtures.call('post', `orders/${id}/flags/${flag.id}/resolve`).expect(200);
    await restock(id).expect(200);
    expect(await fixtures.stockOf(variantId)).toBe(before + 2);
  });
});
