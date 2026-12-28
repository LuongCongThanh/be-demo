import { randomUUID } from 'node:crypto';
import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { FakeClock } from '#src/infrastructure/clock/testing/fake-clock.js';
import { PrismaService } from '#src/infrastructure/database/prisma.service.js';
import { OutboxProcessorService } from '#src/infrastructure/outbox/outbox-processor.service.js';
import { FakeGhnClient } from '#src/modules/fulfillment/testing/fake-ghn-client.js';
import { CatalogFixtures } from '../support/catalog-fixtures.js';
import { CodOrderFixtures } from '../support/cod-order-fixtures.js';
import { createTestApp } from '../support/create-test-app.js';
import { createTestWorker, type TestWorker } from '../support/create-test-worker.js';
import { TestAccounts, type TestAccount } from '../support/test-accounts.js';

const TEST_EMAIL_DOMAIN = '@shipment-handover.e2e-test.local';
const TEST_CODE_PREFIX = 'E2SH';
const PHONE_PREFIX = '0999033';

/** Bàn giao qua API, worker xử lý sự kiện với GHN giả (Ticket 32, fulfillment.md §5.1, business/05 §4.5). */
describe('Shipment hand-over through the worker (e2e)', () => {
  let app: INestApplication;
  let worker: TestWorker;
  let prisma: PrismaService;
  let processor: OutboxProcessorService;
  let ghn: FakeGhnClient;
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
    ghn = new FakeGhnClient(`E2E${randomUUID().slice(0, 8)}-`);
    worker = await createTestWorker({ clock: new FakeClock(), ghn });
    processor = worker.moduleRef.get(OutboxProcessorService);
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
    await worker.close();
    await app.close();
  });

  const server = () => app.getHttpServer();
  const auth = () => ({ Authorization: `Bearer ${staff.token}` });

  async function packingOrder() {
    const order = await orders.place(buyer.token, [{ variantId, quantity: 2 }]);
    await request(server()).post(`/api/v1/admin/orders/${order.id}/confirm`).set(auth()).expect(200);
    await request(server()).post(`/api/v1/admin/orders/${order.id}/start-packing`).set(auth()).expect(200);
    return order;
  }

  /** Bàn giao rồi để worker xử lý sự kiện vừa phát; trả về ID sự kiện. */
  async function handOverAndProcess(orderId: string): Promise<string> {
    await request(server()).post(`/api/v1/admin/orders/${orderId}/hand-over`).set(auth()).expect(202);
    const event = await prisma.outboxEvent.findFirstOrThrow({
      where: { aggregateId: orderId, type: 'fulfillment.handover-requested', status: 'PENDING' },
    });
    await processor.process(event.id);
    return event.id;
  }

  const orderOf = (orderId: string) => prisma.order.findUniqueOrThrow({ where: { id: orderId }, select: { status: true } });
  const shipmentOf = (orderId: string) => prisma.shipment.findUniqueOrThrow({ where: { orderId } });
  /** Cờ do Vận đơn; Tính thử của spec dùng Phí ship dự phòng nên đơn nào cũng có thêm Cờ `SHIPPING_FEE_FALLBACK`. */
  const flagsOf = (orderId: string) =>
    prisma.orderFlag.findMany({ where: { orderId, type: { not: 'SHIPPING_FEE_FALLBACK' } }, select: { type: true, details: true } });
  const stockOf = async () => (await prisma.inventory.findUniqueOrThrow({ where: { variantId } })).quantity;

  it('T10, BR-INV-10: once GHN creates the shipment the system ships the order and clears awaiting dispatch, stock unchanged [TC-SHP-005]', async () => {
    const order = await packingOrder();
    const stock = await stockOf();

    const eventId = await handOverAndProcess(order.id);

    expect((await orderOf(order.id)).status).toBe('SHIPPING');
    const history = await prisma.orderStatusHistory.findMany({ where: { orderId: order.id, transition: 'T10' } });
    expect(history).toEqual([expect.objectContaining({ fromStatus: 'PACKING', toStatus: 'SHIPPING', actorType: 'SYSTEM', actorUserId: null })]);
    expect(await prisma.awaitingDispatchItem.count({ where: { orderId: order.id } })).toBe(0);
    expect(await stockOf()).toBe(stock);
    const shipment = await shipmentOf(order.id);
    expect(shipment).toMatchObject({ status: 'CREATED', carrierFee: 22_000n });
    expect(ghn.createRequests.at(-1)).toMatchObject({ clientOrderCode: order.orderNumber, toWardName: 'Phường Sài Gòn', serviceTypeId: 2 });
    expect((await prisma.outboxEvent.findUniqueOrThrow({ where: { id: eventId } })).status).toBe('DONE');
    expect(await prisma.outboxEvent.count({ where: { aggregateId: order.id, type: 'fulfillment.shipment-created' } })).toBe(1);
  });

  it('T10: running the event again ships nothing twice and does not call GHN again [TC-SHP-006]', async () => {
    const order = await packingOrder();
    const eventId = await handOverAndProcess(order.id);
    const calls = ghn.createRequests.length;

    await prisma.outboxEvent.update({ where: { id: eventId }, data: { status: 'PENDING' } });
    await processor.process(eventId);

    expect(await prisma.orderStatusHistory.count({ where: { orderId: order.id, transition: 'T10' } })).toBe(1);
    expect(ghn.createRequests).toHaveLength(calls);
    expect(await prisma.outboxEvent.count({ where: { aggregateId: order.id, type: 'fulfillment.shipment-created' } })).toBe(1);
  });

  it('BR-SHP-05: a GHN rejection keeps the order PACKING with one shipment_creation_failed flag holding the GHN error [TC-SHP-007]', async () => {
    const order = await packingOrder();
    ghn.answers.push({ kind: 'rejected', message: 'PHONE_INVALID: Số điện thoại không hợp lệ' });

    const eventId = await handOverAndProcess(order.id);

    expect((await orderOf(order.id)).status).toBe('PACKING');
    expect(await shipmentOf(order.id)).toMatchObject({ status: 'CREATION_FAILED', lastError: 'PHONE_INVALID: Số điện thoại không hợp lệ' });
    expect(await flagsOf(order.id)).toEqual([{ type: 'SHIPMENT_CREATION_FAILED', details: { error: 'PHONE_INVALID: Số điện thoại không hợp lệ' } }]);
    expect((await prisma.outboxEvent.findUniqueOrThrow({ where: { id: eventId } })).status).toBe('DONE');
    expect(await prisma.awaitingDispatchItem.count({ where: { orderId: order.id } })).toBe(1);
  });

  it('BR-SHP-05: an unanswered GHN call leaves the shipment creation_unknown without a flag and retries the event [TC-SHP-008]', async () => {
    const order = await packingOrder();
    ghn.answers.push({ kind: 'unavailable', message: 'GHN returned HTTP 503' });

    const eventId = await handOverAndProcess(order.id);

    expect((await orderOf(order.id)).status).toBe('PACKING');
    expect(await shipmentOf(order.id)).toMatchObject({ status: 'CREATION_UNKNOWN', lastError: 'GHN returned HTTP 503' });
    expect(await flagsOf(order.id)).toEqual([]);
    expect(await prisma.outboxEvent.findUniqueOrThrow({ where: { id: eventId } })).toMatchObject({ status: 'PENDING', attempts: 1 });
  });

  it('BR-SHP-05: a hand-over after a failure reuses the shipment row, and a retry after a lost answer gets the same GHN shipment [TC-SHP-009]', async () => {
    const order = await packingOrder();
    ghn.answers.push({ kind: 'rejected', message: 'USER_ERR_COMMON: Sai địa chỉ' });
    await handOverAndProcess(order.id);
    const failed = await shipmentOf(order.id);

    ghn.answers.push({ kind: 'lost' });
    const eventId = await handOverAndProcess(order.id);
    expect(await shipmentOf(order.id)).toMatchObject({ id: failed.id, status: 'CREATION_UNKNOWN' });
    const created = ghn.createdCount;

    await processor.process(eventId);

    const shipment = await shipmentOf(order.id);
    expect(shipment).toMatchObject({ id: failed.id, status: 'CREATED' });
    expect(ghn.createdCount).toBe(created);
    expect(ghn.createRequests.filter((call) => call.clientOrderCode === order.orderNumber)).toHaveLength(3);
    expect((await orderOf(order.id)).status).toBe('SHIPPING');
  });

  it('BR-SHP-05: while the outcome is unknown a second hand-over is 409 shipment_in_progress [TC-SHP-010]', async () => {
    const order = await packingOrder();
    ghn.answers.push({ kind: 'unavailable', message: 'timeout' });
    await handOverAndProcess(order.id);

    const response = await request(server()).post(`/api/v1/admin/orders/${order.id}/hand-over`).set(auth()).expect(409);

    expect(response.body).toMatchObject({ code: 'shipment_in_progress' });
    expect(await prisma.outboxEvent.count({ where: { aggregateId: order.id, type: 'fulfillment.handover-requested' } })).toBe(1);
  });

  it('Mục 4.5: a shipment created for an order cancelled meanwhile is cancelled at GHN and the order flagged [TC-SHP-013]', async () => {
    const order = await packingOrder();
    await request(server()).post(`/api/v1/admin/orders/${order.id}/hand-over`).set(auth()).expect(202);
    const event = await prisma.outboxEvent.findFirstOrThrow({ where: { aggregateId: order.id, type: 'fulfillment.handover-requested' } });
    // Đơn đã sang CANCELLED trước khi worker kịp chuyển T10 (khe giữa lúc GHN tạo xong và giao dịch T10).
    await prisma.order.update({ where: { id: order.id }, data: { status: 'CANCELLED' } });

    await processor.process(event.id);

    const shipment = await shipmentOf(order.id);
    expect(shipment.status).toBe('CANCELLED');
    expect(ghn.cancelRequests).toContain(shipment.ghnOrderCode);
    expect(await flagsOf(order.id)).toEqual([{ type: 'SHIPMENT_EXCEPTION', details: { reason: 'created_for_cancelled_order' } }]);
    expect((await orderOf(order.id)).status).toBe('CANCELLED');
  });
});
