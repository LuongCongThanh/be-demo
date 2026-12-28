import { randomUUID } from 'node:crypto';
import { INestApplication, Logger } from '@nestjs/common';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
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

const TEST_EMAIL_DOMAIN = '@shipment-status.e2e-test.local';
const TEST_CODE_PREFIX = 'E2SS';
const PHONE_PREFIX = '0999129';
/** Giống `GHN_WEBHOOK_SECRET` mà `vitest.config.e2e.ts` đặt. */
const SECRET = 'e2e-ghn-webhook-secret';
const MINUTE = 60_000;

/** Callback GHN qua API, worker áp dụng vào đơn: T11, T12, Cờ, thử lại (Ticket 128, fulfillment §5.2, 04-data-flows §9.3). */
describe('GHN status applied to orders through the worker (e2e)', () => {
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
  /** Thời điểm GHN của callback kế tiếp: tăng dần để mỗi callback là một sự kiện khác. */
  let ghnTime = Date.parse('2026-12-24T00:00:00.000Z');

  beforeAll(async () => {
    const created = await createTestApp();
    app = created.app;
    prisma = created.moduleFixture.get(PrismaService);
    clock = new FakeClock();
    worker = await createTestWorker({ clock, ghn: new FakeGhnClient(`E2SS${randomUUID().slice(0, 8)}-`) });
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

  const server = () => app.getHttpServer();
  const auth = () => ({ Authorization: `Bearer ${staff.token}` });

  /** Đơn COD đã bàn giao và GHN đã tạo Vận đơn (T10): `SHIPPING`. */
  async function shippingOrder() {
    const order = await orders.place(buyer.token, [{ variantId, quantity: 1 }]);
    await request(server()).post(`/api/v1/admin/orders/${order.id}/confirm`).set(auth()).expect(200);
    await request(server()).post(`/api/v1/admin/orders/${order.id}/start-packing`).set(auth()).expect(200);
    await request(server()).post(`/api/v1/admin/orders/${order.id}/hand-over`).set(auth()).expect(202);
    const event = await prisma.outboxEvent.findFirstOrThrow({ where: { aggregateId: order.id, type: 'fulfillment.handover-requested' } });
    await worker.moduleRef.get(OutboxProcessorService).process(event.id);
    const shipment = await prisma.shipment.findUniqueOrThrow({ where: { orderId: order.id } });
    expect((await orderOf(order.id)).status).toBe('SHIPPING');
    return { id: order.id, ghnOrderCode: shipment.ghnOrderCode! };
  }

  const ghnSays = async (ghnOrderCode: string, status: string) => {
    ghnTime += MINUTE;
    await request(server())
      .post('/api/v1/webhooks/ghn')
      .set('x-ghn-webhook-secret', SECRET)
      .send({ OrderCode: ghnOrderCode, Status: status, Time: new Date(ghnTime).toISOString(), Type: 'switch_status' })
      .expect(200);
  };

  /** Lượt chạy của job worker, với đồng hồ worker đã qua mọi lịch thử đang chờ. */
  const runWorker = async (advanceMs = 0) => {
    clock.set(new Date(Math.max(Date.now(), clock.now().getTime()) + advanceMs + 1_000));
    await worker.moduleRef.get(ShipmentEventApplicationService).applyDue();
  };

  const orderOf = (orderId: string) => prisma.order.findUniqueOrThrow({ where: { id: orderId }, select: { status: true, deliveredAt: true } });
  const codOf = (orderId: string) => prisma.codCollection.findUniqueOrThrow({ where: { orderId }, select: { status: true, collectedAt: true } });
  const historyOf = (orderId: string) =>
    prisma.orderStatusHistory.findMany({ where: { orderId, transition: { in: ['T11', 'T12'] } }, select: { transition: true, actorType: true } });
  /** Cờ do Vận đơn; Tính thử của spec dùng Phí ship dự phòng nên đơn nào cũng có thêm Cờ `SHIPPING_FEE_FALLBACK`. */
  const flagsOf = (orderId: string) =>
    prisma.orderFlag.findMany({ where: { orderId, type: { not: 'SHIPPING_FEE_FALLBACK' } }, select: { type: true, details: true } });
  const eventsOf = (orderId: string) => prisma.shipmentEvent.findMany({ where: { shipment: { orderId } }, orderBy: { occurredAt: 'asc' } });

  it('T11: delivered makes the COD order DELIVERED with delivered_at at the GHN time and records the COD collected [TC-SHP-019]', async () => {
    const order = await shippingOrder();

    await ghnSays(order.ghnOrderCode, 'delivering');
    await ghnSays(order.ghnOrderCode, 'delivered');
    const deliveredByGhn = new Date(ghnTime);
    await runWorker();

    expect(await orderOf(order.id)).toEqual({ status: 'DELIVERED', deliveredAt: deliveredByGhn });
    expect(await historyOf(order.id)).toEqual([{ transition: 'T11', actorType: 'SYSTEM' }]);
    expect((await codOf(order.id)).status).toBe('COLLECTED');
    expect((await eventsOf(order.id)).every((event) => event.appliedAt !== null)).toBe(true);
  });

  it('T12: the first return makes the order RETURNED_TO_SENDER and cancels the COD receivable; returned later changes nothing [TC-SHP-020]', async () => {
    const order = await shippingOrder();

    await ghnSays(order.ghnOrderCode, 'return');
    await ghnSays(order.ghnOrderCode, 'returned');
    await runWorker();

    expect((await orderOf(order.id)).status).toBe('RETURNED_TO_SENDER');
    expect(await historyOf(order.id)).toEqual([{ transition: 'T12', actorType: 'SYSTEM' }]);
    expect((await codOf(order.id)).status).toBe('CANCELLED');
    expect((await prisma.shipment.findUniqueOrThrow({ where: { orderId: order.id } })).status).toBe('RETURNED');
  });

  it('BR-SHP-08: lost flags the order once, leaves it SHIPPING and the shipment in EXCEPTION [TC-SHP-021]', async () => {
    const order = await shippingOrder();

    await ghnSays(order.ghnOrderCode, 'lost');
    await ghnSays(order.ghnOrderCode, 'damage');
    await runWorker();

    expect((await orderOf(order.id)).status).toBe('SHIPPING');
    expect(await flagsOf(order.id)).toEqual([{ type: 'SHIPMENT_EXCEPTION', details: { ghnStatus: 'lost' } }]);
    expect((await prisma.shipment.findUniqueOrThrow({ where: { orderId: order.id } })).status).toBe('EXCEPTION');
  });

  it('BR-SHP-08: GHN confirming a cancellation the system asked for is no incident; a cancel nobody asked for is flagged [TC-SHP-022]', async () => {
    const asked = await shippingOrder();
    const unasked = await shippingOrder();
    // Như `cancelShipment` sau khi GHN nhận lệnh huỷ.
    await prisma.shipment.update({ where: { orderId: asked.id }, data: { status: 'CANCELLED' } });

    await ghnSays(asked.ghnOrderCode, 'cancel');
    await ghnSays(unasked.ghnOrderCode, 'cancel');
    await runWorker();

    expect(await flagsOf(asked.id)).toEqual([]);
    expect((await eventsOf(asked.id))[0]?.appliedAt).not.toBeNull();
    expect(await flagsOf(unasked.id)).toEqual([{ type: 'SHIPMENT_EXCEPTION', details: { ghnStatus: 'cancel' } }]);
    expect((await orderOf(unasked.id)).status).toBe('SHIPPING');
  });

  it('BR-SHP-06: delivered arriving before T10 commits waits and is applied once the order is SHIPPING [TC-SHP-023]', async () => {
    const order = await shippingOrder();
    // GHN gọi lại giữa lúc ghi Vận đơn và lúc T10 commit.
    await prisma.order.update({ where: { id: order.id }, data: { status: 'PACKING' } });

    await ghnSays(order.ghnOrderCode, 'delivered');
    await runWorker();
    const [waiting] = await eventsOf(order.id);
    expect([waiting?.appliedAt, waiting?.attempts]).toEqual([null, 1]);
    expect(waiting?.nextAttemptAt?.getTime()).toBe(clock.now().getTime() + MINUTE);

    await prisma.order.update({ where: { id: order.id }, data: { status: 'SHIPPING' } });
    await runWorker(MINUTE);

    expect((await orderOf(order.id)).status).toBe('DELIVERED');
  });

  it('BR-SHP-06: a return after delivery contradicts the final status and is only logged [TC-SHP-024]', async () => {
    const order = await shippingOrder();
    await ghnSays(order.ghnOrderCode, 'delivered');
    await runWorker();
    const warn = vi.spyOn(Logger.prototype, 'warn');

    await ghnSays(order.ghnOrderCode, 'returned');
    await runWorker();

    expect((await orderOf(order.id)).status).toBe('DELIVERED');
    expect(await historyOf(order.id)).toEqual([{ transition: 'T11', actorType: 'SYSTEM' }]);
    expect((await codOf(order.id)).status).toBe('COLLECTED');
    expect(warn).toHaveBeenCalledWith(expect.stringContaining(`contradicts order ${order.id} in DELIVERED`));
    warn.mockRestore();
  });

  it('BR-SHP-06: an event that never applies stops after 10 attempts with an error log [TC-SHP-025]', async () => {
    const order = await shippingOrder();
    await prisma.order.update({ where: { id: order.id }, data: { status: 'PACKING' } });
    const error = vi.spyOn(Logger.prototype, 'error');

    await ghnSays(order.ghnOrderCode, 'delivered');
    for (let attempt = 0; attempt < 10; attempt++) await runWorker(60 * MINUTE);

    const [stopped] = await eventsOf(order.id);
    expect([stopped?.appliedAt, stopped?.attempts, stopped?.nextAttemptAt]).toEqual([null, 10, null]);
    expect(error).toHaveBeenCalledWith(expect.stringContaining(`shipment_event_apply_gave_up: GHN delivered event ${stopped?.id}`));
    error.mockRestore();
    await prisma.order.update({ where: { id: order.id }, data: { status: 'SHIPPING' } });
  });

  it('T11: when the COD receivable is missing the transaction rolls back and the event waits for another try [TC-SHP-026]', async () => {
    const order = await shippingOrder();
    await prisma.codCollection.delete({ where: { orderId: order.id } });

    await ghnSays(order.ghnOrderCode, 'delivered');
    await runWorker();

    expect(await orderOf(order.id)).toEqual({ status: 'SHIPPING', deliveredAt: null });
    expect(await historyOf(order.id)).toEqual([]);
    const [waiting] = await eventsOf(order.id);
    expect([waiting?.appliedAt, waiting?.attempts]).toEqual([null, 1]);
  });
});
