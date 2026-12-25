import { randomUUID } from 'node:crypto';
import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { PrismaService } from '#src/infrastructure/database/prisma.service.js';
import { CatalogFixtures } from '../../support/catalog-fixtures.js';
import { CodOrderFixtures } from '../../support/cod-order-fixtures.js';
import { createTestApp } from '../../support/create-test-app.js';
import { TestAccounts } from '../../support/test-accounts.js';

const TEST_EMAIL_DOMAIN = '@ghn-webhook.e2e-test.local';
const TEST_CODE_PREFIX = 'E2GW';
const PHONE_PREFIX = '0999128';
/** Giống `GHN_WEBHOOK_SECRET` mà `vitest.config.e2e.ts` đặt. */
const SECRET = 'e2e-ghn-webhook-secret';

/** Callback trạng thái đơn của GHN: xác thực, kiểm body, lưu một lần. Áp dụng vào đơn ở `test/system/shipment-status.e2e-spec.ts`. */
describe('Callback — GHN order status (e2e)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let accounts: TestAccounts;
  let catalog: CatalogFixtures;
  let orders: CodOrderFixtures;
  let buyerToken: string;
  let variantId: string;

  beforeAll(async () => {
    const created = await createTestApp();
    app = created.app;
    prisma = created.moduleFixture.get(PrismaService);
    accounts = new TestAccounts(app, created.moduleFixture, TEST_EMAIL_DOMAIN);
    const admin = await accounts.create('ADMIN');
    buyerToken = (await accounts.create('CUSTOMER')).token;
    catalog = new CatalogFixtures(app, prisma, admin.token, TEST_CODE_PREFIX);
    orders = new CodOrderFixtures(app, prisma, PHONE_PREFIX);
    variantId = await catalog.variant(await catalog.activeProduct(await catalog.category()), { price: 150_000, stock: 50 });
  });

  afterAll(async () => {
    await orders.cleanup();
    await catalog.cleanup();
    await accounts.cleanup();
    await app.close();
  });

  /** Đơn có Vận đơn đã tạo ở GHN (trạng thái đơn không ảnh hưởng tới việc lưu sự kiện). */
  async function shipment() {
    const order = await orders.place(buyerToken, [{ variantId, quantity: 1 }]);
    const ghnOrderCode = `E2GW${randomUUID().slice(0, 8).toUpperCase()}`;
    const row = await prisma.shipment.create({ data: { orderId: order.id, status: 'CREATED', ghnOrderCode, codAmount: 0n } });
    return { id: row.id, ghnOrderCode };
  }

  const callback = (body: Record<string, unknown>, secret: string | null = SECRET) => {
    const call = request(app.getHttpServer()).post('/api/v1/webhooks/ghn');
    return (secret === null ? call : call.set('x-ghn-webhook-secret', secret)).send(body);
  };

  const ghnBody = (orderCode: string, status: string, time: string) => ({
    OrderCode: orderCode,
    ClientOrderCode: 'ORD-X',
    Type: 'switch_status',
    Status: status,
    Time: time,
    Reason: '',
    ShipperName: 'Nguyễn Văn A',
    ShipperPhone: '0900000000',
    Fee: { MainService: 22_000 },
  });

  it('BR-SHP-06: a callback is stored once with only its status fields; progress is applied at once, delivered waits for the worker [TC-SHP-015]', async () => {
    const { id, ghnOrderCode } = await shipment();

    await callback(ghnBody(ghnOrderCode, 'delivering', '2026-12-24T03:00:00.000Z')).expect(200, { received: true });
    await callback(ghnBody(ghnOrderCode, 'delivered', '2026-12-24T03:15:00.000Z')).expect(200);
    await callback({ ...ghnBody(ghnOrderCode, 'delivered', '2026-12-24T03:15:00.000Z'), Type: 'update_fee' }).expect(200);

    const events = await prisma.shipmentEvent.findMany({ where: { shipmentId: id }, orderBy: { occurredAt: 'asc' } });
    expect(events.map((event) => [event.source, event.ghnStatus, event.appliedAt === null])).toEqual([
      ['WEBHOOK', 'delivering', false],
      ['WEBHOOK', 'delivered', true],
    ]);
    expect(events[1]!.rawPayload).toEqual({
      OrderCode: ghnOrderCode,
      ClientOrderCode: 'ORD-X',
      Type: 'switch_status',
      Status: 'delivered',
      Time: '2026-12-24T03:15:00.000Z',
      Reason: '',
    });
    const row = await prisma.shipment.findUniqueOrThrow({ where: { id } });
    expect([row.status, row.lastEventAt?.toISOString()]).toEqual(['DELIVERED', '2026-12-24T03:15:00.000Z']);

    // Sự kiện cũ tới trễ được lưu nhưng không kéo Vận đơn lùi.
    await callback(ghnBody(ghnOrderCode, 'picked', '2026-12-24T01:00:00.000Z')).expect(200);
    expect((await prisma.shipment.findUniqueOrThrow({ where: { id } })).status).toBe('DELIVERED');
  });

  it('BR-SHP-06: a wrong or missing secret is refused with 401 and nothing is stored [TC-SHP-016]', async () => {
    const { id, ghnOrderCode } = await shipment();
    const body = ghnBody(ghnOrderCode, 'delivered', '2026-12-24T03:15:00.000Z');

    await callback(body, 'not-the-secret').expect(401);
    await callback(body, null).expect(401);

    expect(await prisma.shipmentEvent.count({ where: { shipmentId: id } })).toBe(0);
  });

  it.each([
    ['OrderCode is missing', { Status: 'delivered', Time: '2026-12-24T03:15:00.000Z' }],
    ['Status is empty', { OrderCode: 'E2GWX', Status: ' ', Time: '2026-12-24T03:15:00.000Z' }],
    ['Time is not a date', { OrderCode: 'E2GWX', Status: 'delivered', Time: 'yesterday' }],
  ])('BR-SHP-06: a callback whose %s is refused with 400 [TC-SHP-017]', async (_case, body) => {
    const response = await callback(body).expect(400);
    expect(response.body.message).toBe('GHN callback needs OrderCode, Status and a valid Time');
  });

  it('BR-SHP-06: a callback for an order code no shipment has is acknowledged and dropped [TC-SHP-018]', async () => {
    const before = await prisma.shipmentEvent.count();

    await callback(ghnBody(`E2GW-UNKNOWN-${randomUUID()}`, 'delivered', '2026-12-24T03:15:00.000Z')).expect(200, { received: true });

    expect(await prisma.shipmentEvent.count()).toBe(before);
  });
});
