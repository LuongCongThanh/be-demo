import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { PrismaService } from '#src/infrastructure/database/prisma.service.js';
import { CatalogFixtures } from '../support/catalog-fixtures.js';
import { CodOrderFixtures } from '../support/cod-order-fixtures.js';
import { createTestApp } from '../support/create-test-app.js';
import { TestAccounts, type TestAccount } from '../support/test-accounts.js';

const TEST_EMAIL_DOMAIN = '@shipment-handover-race.e2e-test.local';
const TEST_CODE_PREFIX = 'E2SR';
const PHONE_PREFIX = '0999034';

/** Hai Staff bàn giao cùng một đơn cùng lúc trên PostgreSQL thật: khoá đơn và UK `order_id` chỉ cho một Vận đơn. */
describe('Shipment hand-over race (e2e)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let accounts: TestAccounts;
  let catalog: CatalogFixtures;
  let orders: CodOrderFixtures;
  let staff: TestAccount;
  let otherStaff: TestAccount;
  let buyer: TestAccount;
  let variantId: string;

  beforeAll(async () => {
    const created = await createTestApp();
    app = created.app;
    prisma = created.moduleFixture.get(PrismaService);
    accounts = new TestAccounts(app, created.moduleFixture, TEST_EMAIL_DOMAIN);
    const admin = await accounts.create('ADMIN');
    staff = await accounts.create('STAFF');
    otherStaff = await accounts.create('STAFF');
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

  it('BR-SHP-05: two simultaneous hand-overs of one order make one shipment and one event; the other is 409 shipment_in_progress [TC-SHP-011]', async () => {
    const order = await orders.place(buyer.token, [{ variantId, quantity: 1 }]);
    await request(server()).post(`/api/v1/admin/orders/${order.id}/confirm`).set(auth(staff.token)).expect(200);
    await request(server()).post(`/api/v1/admin/orders/${order.id}/start-packing`).set(auth(staff.token)).expect(200);

    const responses = await Promise.all(
      [staff, otherStaff].map((actor) => request(server()).post(`/api/v1/admin/orders/${order.id}/hand-over`).set(auth(actor.token))),
    );

    expect(responses.map((response) => response.status).sort()).toEqual([202, 409]);
    expect(responses.find((response) => response.status === 409)?.body).toMatchObject({ code: 'shipment_in_progress' });
    expect(await prisma.shipment.count({ where: { orderId: order.id } })).toBe(1);
    expect(await prisma.outboxEvent.count({ where: { aggregateId: order.id, type: 'fulfillment.handover-requested' } })).toBe(1);
  });

  it('BR-ORD-10.1: a contact edit racing the hand-over is either in the order before GHN gets it or refused [TC-SOPS-014]', async () => {
    const order = await orders.place(buyer.token, [{ variantId, quantity: 1 }]);
    await prisma.order.update({ where: { id: order.id }, data: { status: 'PACKING' } });

    const [edit, handOver] = await Promise.all([
      request(server()).patch(`/api/v1/admin/orders/${order.id}/contact`).set(auth(staff.token)).send({ contactName: 'Edited' }),
      request(server()).post(`/api/v1/admin/orders/${order.id}/hand-over`).set(auth(otherStaff.token)),
    ]);

    expect(handOver.status).toBe(202);
    expect([200, 409]).toContain(edit.status);
    const { contactName } = await prisma.order.findUniqueOrThrow({ where: { id: order.id } });
    expect(contactName === 'Edited').toBe(edit.status === 200);
    const [edited, handedOver] = await Promise.all(
      ['order.contact-update', 'order.hand-over'].map((action) => prisma.auditLog.findFirst({ where: { entityId: order.id, action } })),
    );
    if (edit.status === 200) expect(edited!.createdAt.getTime()).toBeLessThanOrEqual(handedOver!.createdAt.getTime());
    else expect([edited, edit.body.code]).toEqual([null, 'shipment_in_progress']);
  });
});
