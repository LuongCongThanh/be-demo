import { randomUUID } from 'node:crypto';
import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { PrismaService } from '#src/infrastructure/database/prisma.service.js';
import { CatalogFixtures } from '../../support/catalog-fixtures.js';
import { CodOrderFixtures } from '../../support/cod-order-fixtures.js';
import { createTestApp } from '../../support/create-test-app.js';
import { TestAccounts, type TestAccount } from '../../support/test-accounts.js';

const TEST_EMAIL_DOMAIN = '@order-handover.e2e-test.local';
const TEST_CODE_PREFIX = 'E2HO';
const PHONE_PREFIX = '0999032';

/** Route bàn giao của Staff; worker và GHN ở `test/system/shipment-handover.e2e-spec.ts`. */
describe('Admin — order hand-over (e2e)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let accounts: TestAccounts;
  let catalog: CatalogFixtures;
  let orders: CodOrderFixtures;
  let staff: TestAccount;
  let buyer: TestAccount;
  let variantId: string;

  beforeAll(async () => {
    const created = await createTestApp();
    app = created.app;
    prisma = created.moduleFixture.get(PrismaService);
    accounts = new TestAccounts(app, created.moduleFixture, TEST_EMAIL_DOMAIN);
    const admin = await accounts.create('ADMIN');
    staff = await accounts.create('STAFF');
    buyer = await accounts.create('CUSTOMER');
    catalog = new CatalogFixtures(app, prisma, admin.token, TEST_CODE_PREFIX);
    orders = new CodOrderFixtures(app, prisma, PHONE_PREFIX);
    const productId = await catalog.activeProduct(await catalog.category());
    variantId = await catalog.variant(productId, { price: 150_000, stock: 50 });
  });

  afterAll(async () => {
    await orders.cleanup();
    await catalog.cleanup();
    await accounts.cleanup();
    await app.close();
  });

  const server = () => app.getHttpServer();
  const auth = (token: string) => ({ Authorization: `Bearer ${token}` });

  async function packingOrder() {
    const order = await orders.place(buyer.token, [{ variantId, quantity: 2 }]);
    await request(server()).post(`/api/v1/admin/orders/${order.id}/confirm`).set(auth(staff.token)).expect(200);
    await request(server()).post(`/api/v1/admin/orders/${order.id}/start-packing`).set(auth(staff.token)).expect(200);
    return order;
  }

  const handOver = (orderId: string, token = staff.token) => request(server()).post(`/api/v1/admin/orders/${orderId}/hand-over`).set(auth(token));

  it('BR-SHP-05, BR-SHP-07: hand-over is 202, the order stays PACKING, the shipment is creating with the total as COD and the event holds only ids [TC-SHP-003]', async () => {
    const order = await packingOrder();

    const response = await handOver(order.id).expect(202);

    expect(response.body).toMatchObject({ id: order.id, status: 'PACKING' });
    const shipment = await prisma.shipment.findUniqueOrThrow({ where: { orderId: order.id } });
    const placed = await prisma.order.findUniqueOrThrow({ where: { id: order.id }, select: { total: true } });
    expect(shipment).toMatchObject({ status: 'CREATING', ghnOrderCode: null, codAmount: placed.total, handedOverById: staff.id });
    const events = await prisma.outboxEvent.findMany({ where: { aggregateType: 'order', aggregateId: order.id } });
    expect(events.map(({ type, payload, status }) => ({ type, payload, status }))).toEqual([
      { type: 'fulfillment.handover-requested', payload: { orderId: order.id }, status: 'PENDING' },
    ]);
    const audit = await prisma.auditLog.findFirstOrThrow({ where: { entityType: 'order', entityId: order.id, action: 'order.hand-over' } });
    expect(audit.actorUserId).toBe(staff.id);
  });

  it('BR-SHP-05: an unknown order is 404, an order not packing is 409 invalid_transition, a shipment in progress is 409 shipment_in_progress, only Staff may hand over [TC-SHP-004]', async () => {
    await handOver(randomUUID()).expect(404);
    await handOver('not-a-uuid').expect(400);

    const placed = await orders.place(buyer.token, [{ variantId, quantity: 1 }]);
    expect((await handOver(placed.id).expect(409)).body).toMatchObject({ code: 'invalid_transition' });

    const order = await packingOrder();
    await request(server()).post(`/api/v1/admin/orders/${order.id}/hand-over`).expect(401);
    await handOver(order.id, buyer.token).expect(403);
    await handOver(order.id).expect(202);
    expect((await handOver(order.id).expect(409)).body).toMatchObject({ code: 'shipment_in_progress' });
    expect(await prisma.outboxEvent.count({ where: { aggregateId: order.id } })).toBe(1);
  });

  it('Mục 4.5, T9: cancelling an order whose shipment is being created is 409 shipment_creation_pending and returns nothing [TC-SHP-012]', async () => {
    const order = await packingOrder();
    await handOver(order.id).expect(202);

    const single = await request(server())
      .post(`/api/v1/admin/orders/${order.id}/cancel`)
      .set(auth(staff.token))
      .send({ reason: 'Khách đổi ý' })
      .expect(409);
    expect(single.body).toMatchObject({ code: 'shipment_creation_pending' });

    const after = await prisma.order.findUniqueOrThrow({ where: { id: order.id }, select: { status: true } });
    expect(after.status).toBe('PACKING');
    expect(await prisma.awaitingDispatchItem.count({ where: { orderId: order.id } })).toBe(1);
  });
});
