import { randomUUID } from 'node:crypto';
import { INestApplication, Logger } from '@nestjs/common';
import request from 'supertest';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { FakeClock } from '#src/infrastructure/clock/testing/fake-clock.js';
import { PrismaService } from '#src/infrastructure/database/prisma.service.js';
import { OutboxProcessorService } from '#src/infrastructure/outbox/outbox-processor.service.js';
import { ShipmentEventApplicationService } from '#src/modules/checkout/services/shipment-event-application.service.js';
import { ShipmentReconciliationService } from '#src/modules/checkout/services/shipment-reconciliation.service.js';
import { FakeGhnClient, type FakeGhnAnswer } from '#src/modules/fulfillment/testing/fake-ghn-client.js';
import { CatalogFixtures } from '../support/catalog-fixtures.js';
import { CodOrderFixtures } from '../support/cod-order-fixtures.js';
import { createTestApp } from '../support/create-test-app.js';
import { createTestWorker, type TestWorker } from '../support/create-test-worker.js';
import { TestAccounts, type TestAccount } from '../support/test-accounts.js';

const TEST_EMAIL_DOMAIN = '@shipment-reconciliation.e2e-test.local';
const TEST_CODE_PREFIX = 'E2SR';
const PHONE_PREFIX = '0999130';
const SECRET = 'e2e-ghn-webhook-secret';
const MINUTE = 60_000;
const HOUR = 60 * MINUTE;

/** Đối soát GHN mỗi 15 phút trong worker, với GHN giả (Ticket 128, fulfillment §10.1, business/05 §4.5). */
describe('GHN reconciliation through the worker (e2e)', () => {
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
    ghn = new FakeGhnClient(`E2SR${randomUUID().slice(0, 8)}-`);
    worker = await createTestWorker({ clock, ghn });
    accounts = new TestAccounts(app, created.moduleFixture, TEST_EMAIL_DOMAIN);
    const admin = await accounts.create('ADMIN');
    staff = await accounts.create('STAFF');
    buyer = await accounts.create('CUSTOMER');
    catalog = new CatalogFixtures(app, prisma, admin.token, TEST_CODE_PREFIX);
    orders = new CodOrderFixtures(app, prisma, PHONE_PREFIX);
    variantId = await catalog.variant(await catalog.activeProduct(await catalog.category()), { price: 150_000, stock: 50 });
  });

  afterEach(() => {
    vi.restoreAllMocks();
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

  /** Đơn đã bàn giao; worker xử lý sự kiện bàn giao một lần với câu trả lời `answer` của GHN. */
  async function handedOver(answer: FakeGhnAnswer = { kind: 'created' }) {
    const order = await orders.place(buyer.token, [{ variantId, quantity: 1 }]);
    await request(server()).post(`/api/v1/admin/orders/${order.id}/confirm`).set(auth()).expect(200);
    await request(server()).post(`/api/v1/admin/orders/${order.id}/start-packing`).set(auth()).expect(200);
    await request(server()).post(`/api/v1/admin/orders/${order.id}/hand-over`).set(auth()).expect(202);
    const event = await prisma.outboxEvent.findFirstOrThrow({ where: { aggregateId: order.id, type: 'fulfillment.handover-requested' } });
    ghn.answers.push(answer);
    await worker.moduleRef.get(OutboxProcessorService).process(event.id);
    return order;
  }

  /** Lượt Đối soát rồi lượt áp dụng sự kiện, đồng hồ worker tiến `advanceMs` (sau mọi lịch đang chờ). */
  const reconcile = async (advanceMs = 0) => {
    clock.set(new Date(Math.max(Date.now(), clock.now().getTime()) + advanceMs + 1_000));
    await worker.moduleRef.get(ShipmentReconciliationService).reconcile();
    await worker.moduleRef.get(ShipmentEventApplicationService).applyDue();
  };

  const orderOf = (orderId: string) => prisma.order.findUniqueOrThrow({ where: { id: orderId }, select: { status: true } });
  const shipmentOf = (orderId: string) => prisma.shipment.findUniqueOrThrow({ where: { orderId } });
  /** Cờ do Vận đơn; Tính thử của spec dùng Phí ship dự phòng nên đơn nào cũng có thêm Cờ `SHIPPING_FEE_FALLBACK`. */
  const flagsOf = (orderId: string) =>
    prisma.orderFlag.findMany({ where: { orderId, type: { not: 'SHIPPING_FEE_FALLBACK' } }, select: { type: true, details: true } });

  it('BR-SHP-06: reconciliation stores the GHN status as an event, the order becomes DELIVERED and the late webhook is a duplicate [TC-SHP-027]', async () => {
    const order = await handedOver();
    const { ghnOrderCode } = await shipmentOf(order.id);
    const deliveredAt = new Date('2026-12-24T04:00:00.000Z');
    ghn.statuses.set(ghnOrderCode!, { status: 'delivered', updatedAt: deliveredAt });

    await reconcile();

    expect((await orderOf(order.id)).status).toBe('DELIVERED');
    const events = await prisma.shipmentEvent.findMany({ where: { shipment: { orderId: order.id } } });
    expect(events.map((event) => [event.source, event.ghnStatus, event.occurredAt.toISOString()])).toEqual([
      ['RECONCILIATION', 'delivered', deliveredAt.toISOString()],
    ]);
    await request(server())
      .post('/api/v1/webhooks/ghn')
      .set('x-ghn-webhook-secret', SECRET)
      .send({ OrderCode: ghnOrderCode, Status: 'delivered', Time: deliveredAt.toISOString() })
      .expect(200);
    expect(await prisma.shipmentEvent.count({ where: { shipment: { orderId: order.id } } })).toBe(1);
  });

  it('T10, BR-SHP-05: a creation_unknown shipment GHN did create becomes created and the order SHIPPING [TC-SHP-028]', async () => {
    const order = await handedOver({ kind: 'lost' });
    expect((await shipmentOf(order.id)).status).toBe('CREATION_UNKNOWN');

    await reconcile();

    const shipment = await shipmentOf(order.id);
    expect(shipment.status).toBe('CREATED');
    expect(shipment.ghnOrderCode).toMatch(/^E2SR/);
    expect((await orderOf(order.id)).status).toBe('SHIPPING');
    expect(await prisma.orderStatusHistory.count({ where: { orderId: order.id, transition: 'T10', actorType: 'SYSTEM' } })).toBe(1);
  });

  it('BR-SHP-05: a creation_unknown shipment GHN does not have waits, and 24 hours on becomes creation_failed with a flag [TC-SHP-029]', async () => {
    const order = await handedOver({ kind: 'unavailable', message: 'GHN timed out' });

    await reconcile();
    expect((await shipmentOf(order.id)).status).toBe('CREATION_UNKNOWN');

    await reconcile(24 * HOUR);

    expect((await shipmentOf(order.id)).status).toBe('CREATION_FAILED');
    expect((await orderOf(order.id)).status).toBe('PACKING');
    expect(await flagsOf(order.id)).toEqual([
      { type: 'SHIPMENT_CREATION_FAILED', details: { error: 'GHN has no order for it 24 hours after the last attempt' } },
    ]);
  });

  it('BR-SHP-06: temporary GHN failures back off per shipment and stop after 10 in a row with an error log [TC-SHP-030]', async () => {
    const order = await handedOver();
    const { ghnOrderCode } = await shipmentOf(order.id);
    ghn.lookupFailuresFor.set(`code:${ghnOrderCode}`, Array<'unavailable'>(10).fill('unavailable'));
    const error = vi.spyOn(Logger.prototype, 'error');

    await reconcile();
    const first = await shipmentOf(order.id);
    expect([first.pollAttempts, first.nextPollAt?.getTime()]).toEqual([1, clock.now().getTime() + 15 * MINUTE]);
    for (let run = 1; run < 10; run++) await reconcile(4 * HOUR);

    const stopped = await shipmentOf(order.id);
    expect([stopped.pollAttempts, stopped.nextPollAt]).toEqual([10, null]);
    expect(error).toHaveBeenCalledWith(expect.stringContaining(`shipment_reconciliation_gave_up: shipment ${stopped.id} after 10`));
    const lookups = ghn.lookups.length;
    await reconcile(4 * HOUR);
    expect(ghn.lookups.slice(lookups)).not.toContain(`code:${ghnOrderCode}`);
  });

  it('BR-SHP-06: GHN refusing access (403) stops the run with an error log and does not count as a failure [TC-SHP-031]', async () => {
    const order = await handedOver();
    const { ghnOrderCode } = await shipmentOf(order.id);
    ghn.lookupFailuresFor.set(`code:${ghnOrderCode}`, ['denied']);
    const error = vi.spyOn(Logger.prototype, 'error');

    await reconcile();

    expect(error).toHaveBeenCalledWith(expect.stringContaining('shipment_reconciliation_access_denied'));
    const shipment = await shipmentOf(order.id);
    expect([shipment.pollAttempts, shipment.nextPollAt]).toEqual([0, null]);
  });
});
