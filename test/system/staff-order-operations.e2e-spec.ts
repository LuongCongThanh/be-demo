import { randomUUID } from 'node:crypto';
import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { FakeClock } from '#src/infrastructure/clock/testing/fake-clock.js';
import { PrismaService } from '#src/infrastructure/database/prisma.service.js';
import { OutboxProcessorService } from '#src/infrastructure/outbox/outbox-processor.service.js';
import { OrderCompletionService } from '#src/modules/checkout/services/order-completion.service.js';
import { ShipmentEventApplicationService } from '#src/modules/checkout/services/shipment-event-application.service.js';
import { FakeGhnClient } from '#src/modules/fulfillment/testing/fake-ghn-client.js';
import { CatalogFixtures } from '../support/catalog-fixtures.js';
import { CodOrderFixtures } from '../support/cod-order-fixtures.js';
import { createTestApp } from '../support/create-test-app.js';
import { createTestWorker, type TestWorker } from '../support/create-test-worker.js';
import { TestAccounts, type TestAccount } from '../support/test-accounts.js';

const TEST_EMAIL_DOMAIN = '@staff-order-operations.e2e-test.local';
const TEST_CODE_PREFIX = 'E2SO';
const PHONE_PREFIX = '0999034';
/** Giống `GHN_WEBHOOK_SECRET` mà `vitest.config.e2e.ts` đặt. */
const SECRET = 'e2e-ghn-webhook-secret';
const WEEK = 7 * 24 * 60 * 60_000;

/** Phần worker của Ticket 33: huỷ Vận đơn ở GHN sau T14 và job Hoàn tất T13. */
describe('Staff order operations through the worker (e2e)', () => {
  let app: INestApplication;
  let worker: TestWorker;
  let clock: FakeClock;
  let ghn: FakeGhnClient;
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
    ghn = new FakeGhnClient(`E2SO${randomUUID().slice(0, 8)}-`);
    worker = await createTestWorker({ clock, ghn });
    accounts = new TestAccounts(app, created.moduleFixture, TEST_EMAIL_DOMAIN);
    const admin = await accounts.create('ADMIN');
    staff = await accounts.create('STAFF');
    buyer = await accounts.create('CUSTOMER');
    catalog = new CatalogFixtures(app, prisma, admin.token, TEST_CODE_PREFIX);
    orders = new CodOrderFixtures(app, prisma, PHONE_PREFIX);
    variantId = await catalog.variant(await catalog.activeProduct(await catalog.category()), { price: 150_000, stock: 50 });
  });

  afterAll(async () => {
    await orders.cleanup();
    await catalog.cleanup();
    await accounts.cleanup();
    await worker.close();
    await app.close();
  });

  const post = (path: string, body: object = {}) =>
    request(app.getHttpServer())
      .post(`/api/v1/admin/orders/${path}`)
      .set({ Authorization: `Bearer ${staff.token}` })
      .send(body);
  const processEvent = async (orderId: string, type: string) => {
    const event = await prisma.outboxEvent.findFirstOrThrow({ where: { aggregateId: orderId, type } });
    await worker.moduleRef.get(OutboxProcessorService).process(event.id);
  };
  const ghnSays = async (orderCode: string, status: string, time: string) => {
    await request(app.getHttpServer())
      .post('/api/v1/webhooks/ghn')
      .set('x-ghn-webhook-secret', SECRET)
      .send({ OrderCode: orderCode, Status: status, Time: time })
      .expect(200);
    clock.set(new Date(Date.now() + 1_000));
    await worker.moduleRef.get(ShipmentEventApplicationService).applyDue();
  };

  /** Đơn đã có Vận đơn ở GHN và Cờ sự cố; trả mã GHN. */
  async function incidentOrder(ghnTime: string) {
    const order = await orders.place(buyer.token, [{ variantId, quantity: 1 }]);
    await post(`${order.id}/confirm`).expect(200);
    await post(`${order.id}/start-packing`).expect(200);
    await post(`${order.id}/hand-over`).expect(202);
    await processEvent(order.id, 'fulfillment.handover-requested');
    const ghnOrderCode = (await prisma.shipment.findUniqueOrThrow({ where: { orderId: order.id } })).ghnOrderCode!;
    await ghnSays(ghnOrderCode, 'exception', ghnTime);
    return { id: order.id, ghnOrderCode };
  }
  const openExceptions = (orderId: string) =>
    prisma.orderFlag.findMany({ where: { orderId, type: 'SHIPMENT_EXCEPTION', resolvedAt: null }, select: { details: true } });

  it('T14, BR-SHP-08: an incident is flagged, Staff cancels the order and the worker cancels the GHN shipment once [TC-SOPS-008]', async () => {
    const order = await incidentOrder('2026-12-31T01:00:00.000Z');
    const { ghnOrderCode } = order;

    await post(`${order.id}/cancel`, { reason: 'GHN không giao được', goods: 'NOT_LEFT_WAREHOUSE' }).expect(200);
    await processEvent(order.id, 'ordering.order-cancelled');

    expect(ghn.cancelRequests).toEqual([ghnOrderCode]);
    expect((await prisma.shipment.findUniqueOrThrow({ where: { orderId: order.id } })).status).toBe('CANCELLED');
    // GHN gọi lại xác nhận đã huỷ: không sinh việc mới cho Staff.
    await ghnSays(ghnOrderCode, 'cancel', '2026-12-31T02:00:00.000Z');
    expect(await openExceptions(order.id)).toEqual([]);
  });

  it('T14: when GHN refuses to cancel the shipment, the cancelled order is flagged again for Staff [TC-SOPS-018]', async () => {
    const order = await incidentOrder('2026-12-31T03:00:00.000Z');
    await post(`${order.id}/cancel`, { reason: 'Khách không nhận nữa', goods: 'NOT_LEFT_WAREHOUSE' }).expect(200);
    ghn.cancelAllowed = false;

    await processEvent(order.id, 'ordering.order-cancelled');
    ghn.cancelAllowed = true;

    expect(await openExceptions(order.id)).toEqual([{ details: { reason: 'ghn_cancel_refused' } }]);
    expect(await prisma.shipment.findUniqueOrThrow({ where: { orderId: order.id } })).toMatchObject({
      status: 'EXCEPTION',
      lastError: 'GHN refused to cancel the shipment',
    });
  });

  it('T14, T11: a delivery GHN reported but the worker has not applied yet wins over the cancel [TC-SOPS-017]', async () => {
    const order = await incidentOrder('2026-12-31T04:00:00.000Z');
    await request(app.getHttpServer())
      .post('/api/v1/webhooks/ghn')
      .set('x-ghn-webhook-secret', SECRET)
      .send({ OrderCode: order.ghnOrderCode, Status: 'delivered', Time: '2026-12-31T05:00:00.000Z' })
      .expect(200);

    const res = await post(`${order.id}/cancel`, { reason: 'r', goods: 'LOST_OR_DAMAGED' }).expect(409);
    expect(res.body).toMatchObject({ code: 'invalid_transition' });

    clock.set(new Date(Date.now() + 1_000));
    await worker.moduleRef.get(ShipmentEventApplicationService).applyDue();
    expect((await prisma.order.findUniqueOrThrow({ where: { id: order.id } })).status).toBe('DELIVERED');
    expect((await prisma.codCollection.findUniqueOrThrow({ where: { orderId: order.id } })).status).toBe('COLLECTED');
  });

  async function deliveredOrder(deliveredAt: Date, paymentMethod: 'COD' | 'ONLINE' = 'COD') {
    const { id } = await orders.place(buyer.token, [{ variantId, quantity: 1 }]);
    await prisma.order.update({ where: { id }, data: { status: 'DELIVERED', deliveredAt, paymentMethod } });
    return id;
  }
  // Giờ của job ở năm 2025: job quét mọi đơn của DB test, nên không được chạm đơn DELIVERED của spec khác.
  const orderOf = (id: string) => prisma.order.findUniqueOrThrow({ where: { id }, select: { status: true, completedAt: true } });

  it('T13: an order completes once 7 × 24 hours have passed since delivery, with the time revenue is recorded [TC-SOPS-010]', async () => {
    const now = new Date('2025-06-30T17:00:00.000Z');
    clock.set(now);
    const short = await deliveredOrder(new Date(now.getTime() - WEEK + 1));
    const exact = await deliveredOrder(new Date(now.getTime() - WEEK));
    const online = await deliveredOrder(new Date(now.getTime() - WEEK - 1), 'ONLINE');

    await worker.moduleRef.get(OrderCompletionService).completeDue();

    expect(await orderOf(short)).toEqual({ status: 'DELIVERED', completedAt: null });
    expect(await orderOf(exact)).toEqual({ status: 'COMPLETED', completedAt: now });
    expect(await orderOf(online)).toEqual({ status: 'COMPLETED', completedAt: now });
    expect(
      await prisma.orderStatusHistory.findMany({
        where: { orderId: exact },
        select: { fromStatus: true, toStatus: true, transition: true, actorType: true },
      }),
    ).toEqual([{ fromStatus: 'DELIVERED', toStatus: 'COMPLETED', transition: 'T13', actorType: 'SYSTEM' }]);
  });

  it('T13: two overlapping runs complete an order once [TC-SOPS-011]', async () => {
    const now = new Date('2025-06-30T18:00:00.000Z');
    clock.set(now);
    const id = await deliveredOrder(new Date(now.getTime() - WEEK));
    const job = worker.moduleRef.get(OrderCompletionService);

    await Promise.all([job.completeDue(), job.completeDue()]);

    expect((await orderOf(id)).status).toBe('COMPLETED');
    expect(await prisma.orderStatusHistory.count({ where: { orderId: id, transition: 'T13' } })).toBe(1);
  });
});
