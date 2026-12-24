import { randomUUID } from 'node:crypto';
import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { FakeClock } from '#src/infrastructure/clock/testing/fake-clock.js';
import { PrismaService } from '#src/infrastructure/database/prisma.service.js';
import { OutboxProcessorService } from '#src/infrastructure/outbox/outbox-processor.service.js';
import { ShipmentEventApplicationService } from '#src/modules/checkout/services/shipment-event-application.service.js';
import { FakeGhnClient } from '#src/modules/fulfillment/testing/fake-ghn-client.js';
import { CatalogFixtures } from '../support/catalog-fixtures.js';
import { CodOrderFixtures } from '../support/cod-order-fixtures.js';
import { createTestApp } from '../support/create-test-app.js';
import { createTestWorker, type TestWorker } from '../support/create-test-worker.js';
import { TestAccounts, type TestAccount } from '../support/test-accounts.js';

const TEST_EMAIL_DOMAIN = '@shipment-events-race.e2e-test.local';
const TEST_CODE_PREFIX = 'E2SR';
const PHONE_PREFIX = '0999130';
/** Giống `GHN_WEBHOOK_SECRET` mà `vitest.config.e2e.ts` đặt. */
const SECRET = 'e2e-ghn-webhook-secret';

/**
 * Hai lượt job áp dụng sự kiện chạy chồng nhau (Ticket 128): khoá dòng đơn (`FOR UPDATE`) và `applied_at IS NULL` của
 * `markApplied` để chỉ một lượt đổi đơn. Fake không bắt được, nên chạy trên PostgreSQL thật (prisma-conventions).
 */
describe('Shipment events applied by overlapping worker runs (e2e)', () => {
  let app: INestApplication;
  let worker: TestWorker;
  let clock: FakeClock;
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
    clock = new FakeClock();
    worker = await createTestWorker({ clock, ghn: new FakeGhnClient(`E2SR${randomUUID().slice(0, 8)}-`) });
    accounts = new TestAccounts(app, created.moduleFixture, TEST_EMAIL_DOMAIN);
    const admin = await accounts.create('ADMIN');
    staff = await accounts.create('STAFF');
    buyer = await accounts.create('CUSTOMER');
    catalog = new CatalogFixtures(app, prisma, admin.token, TEST_CODE_PREFIX);
    orders = new CodOrderFixtures(app, prisma, PHONE_PREFIX);
    variantId = await catalog.variant(await catalog.activeProduct(await catalog.category()), { price: 150_000, stock: 10 });
  });

  afterAll(async () => {
    await orders.cleanup();
    await catalog.cleanup();
    await accounts.cleanup();
    await worker.close();
    await app.close();
  });

  const server = () => app.getHttpServer();
  const auth = () => ({ Authorization: `Bearer ${staff.token}` });

  it('T11, BR-SHP-06: two overlapping runs apply a delivered event once: one T11, one COD collected [TC-SHP-032]', async () => {
    const order = await orders.place(buyer.token, [{ variantId, quantity: 1 }]);
    await request(server()).post(`/api/v1/admin/orders/${order.id}/confirm`).set(auth()).expect(200);
    await request(server()).post(`/api/v1/admin/orders/${order.id}/start-packing`).set(auth()).expect(200);
    await request(server()).post(`/api/v1/admin/orders/${order.id}/hand-over`).set(auth()).expect(202);
    const handover = await prisma.outboxEvent.findFirstOrThrow({ where: { aggregateId: order.id, type: 'fulfillment.handover-requested' } });
    await worker.moduleRef.get(OutboxProcessorService).process(handover.id);
    const { ghnOrderCode } = await prisma.shipment.findUniqueOrThrow({ where: { orderId: order.id } });
    await request(server())
      .post('/api/v1/webhooks/ghn')
      .set('x-ghn-webhook-secret', SECRET)
      .send({ OrderCode: ghnOrderCode, Status: 'delivered', Time: '2026-12-24T03:00:00.000Z' })
      .expect(200);
    clock.set(new Date(Date.now() + 1_000));
    const applier = worker.moduleRef.get(ShipmentEventApplicationService);

    await Promise.all([applier.applyDue(), applier.applyDue()]);

    expect((await prisma.order.findUniqueOrThrow({ where: { id: order.id } })).status).toBe('DELIVERED');
    expect(await prisma.orderStatusHistory.count({ where: { orderId: order.id, transition: 'T11' } })).toBe(1);
    expect((await prisma.codCollection.findUniqueOrThrow({ where: { orderId: order.id } })).status).toBe('COLLECTED');
    const events = await prisma.shipmentEvent.findMany({ where: { shipment: { orderId: order.id } } });
    expect(events.map((event) => [event.appliedAt !== null, event.attempts])).toEqual([[true, 0]]);
  });
});
