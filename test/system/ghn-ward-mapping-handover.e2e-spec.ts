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

const TEST_EMAIL_DOMAIN = '@ghn-ward-handover.e2e-test.local';
const TEST_CODE_PREFIX = 'E2GH';
const PHONE_PREFIX = '0999037';
const WARD = '26740';

/** Cờ do phường chưa ánh xạ → Admin ánh xạ → bàn giao lại (US-1004 AC2, Ticket 129), API và worker dùng chung GHN giả. */
describe('Hand-over after mapping a ward to GHN (e2e)', () => {
  let app: INestApplication;
  let worker: TestWorker;
  let prisma: PrismaService;
  let ghn: FakeGhnClient;
  let accounts: TestAccounts;
  let catalog: CatalogFixtures;
  let orders: CodOrderFixtures;
  let admin: TestAccount;
  let staff: TestAccount;
  let buyer: TestAccount;
  let variantId: string;

  beforeAll(async () => {
    ghn = new FakeGhnClient(`E2E${randomUUID().slice(0, 8)}-`);
    ghn.catalogue.push({
      province: { id: 1_000_001, name: 'Hồ Chí Minh', aliases: [] },
      wards: [{ id: 1_003_646, name: 'P. Sài Gòn', aliases: [] }],
    });
    const created = await createTestApp({ ghn });
    app = created.app;
    prisma = created.moduleFixture.get(PrismaService);
    worker = await createTestWorker({ clock: new FakeClock(), ghn });
    accounts = new TestAccounts(app, created.moduleFixture, TEST_EMAIL_DOMAIN);
    admin = await accounts.create('ADMIN');
    staff = await accounts.create('STAFF');
    buyer = await accounts.create('CUSTOMER');
    catalog = new CatalogFixtures(app, prisma, admin.token, TEST_CODE_PREFIX);
    orders = new CodOrderFixtures(app, prisma, PHONE_PREFIX);
    const productId = await catalog.activeProduct(await catalog.category());
    variantId = await catalog.variant(productId, { price: 150_000, stock: 50 });
    await prisma.ghnWardMapping.deleteMany({ where: { wardCode: WARD } });
  });

  afterAll(async () => {
    await prisma.ghnWardMapping.deleteMany({ where: { wardCode: WARD } });
    await orders.cleanup();
    await catalog.cleanup();
    await accounts.cleanup();
    await worker.close();
    await app.close();
  });

  const post = (path: string) =>
    request(app.getHttpServer())
      .post(`/api/v1/admin/orders/${path}`)
      .set({ Authorization: `Bearer ${staff.token}` });

  async function handOverAndProcess(orderId: string): Promise<void> {
    await post(`${orderId}/hand-over`).expect(202);
    const event = await prisma.outboxEvent.findFirstOrThrow({
      where: { aggregateId: orderId, type: 'fulfillment.handover-requested', status: 'PENDING' },
    });
    await worker.moduleRef.get(OutboxProcessorService).process(event.id);
  }

  const statusOf = async (orderId: string) => (await prisma.order.findUniqueOrThrow({ where: { id: orderId } })).status;

  it('US-1004: an order flagged for its unmapped ward ships with the GHN names once the Admin maps it and Staff hands it over again [TC-SHP-039]', async () => {
    const order = await orders.place(buyer.token, [{ variantId, quantity: 1 }]);
    await post(`${order.id}/confirm`).expect(200);
    await post(`${order.id}/start-packing`).expect(200);
    ghn.answers.push({ kind: 'rejected', message: 'USER_ERR_COMMON: Sai phường/xã', mayBeAddress: true });

    await handOverAndProcess(order.id);

    expect(await statusOf(order.id)).toBe('PACKING');
    expect(ghn.createRequests.at(-1)).toMatchObject({ toWardName: 'Phường Sài Gòn', toProvinceName: 'Thành phố Hồ Chí Minh' });
    // Phường chưa ánh xạ nên đơn còn có Cờ `SHIPPING_FEE_FALLBACK` từ lúc đặt.
    const flags = await prisma.orderFlag.findMany({
      where: { orderId: order.id, type: { not: 'SHIPPING_FEE_FALLBACK' } },
      select: { type: true, details: true, resolvedAt: true },
    });
    expect(flags).toEqual([
      { type: 'SHIPMENT_CREATION_FAILED', details: { error: 'USER_ERR_COMMON: Sai phường/xã', reason: 'ghn_ward_unmapped' }, resolvedAt: null },
    ]);

    const mapped = await request(app.getHttpServer())
      .put(`/api/v1/admin/ghn-ward-mappings/${WARD}`)
      .set({ Authorization: `Bearer ${admin.token}` })
      .send({ ghnProvinceId: 1_000_001, ghnWardId: 1_003_646 })
      .expect(200);
    expect(mapped.body).toMatchObject({ flaggedOrderCount: 1, mapping: { verifiedById: admin.id } });
    // Chỉ lưu ánh xạ thì đơn chưa đổi: Quản lý shop bàn giao lại.
    expect(await statusOf(order.id)).toBe('PACKING');

    await handOverAndProcess(order.id);

    expect(await statusOf(order.id)).toBe('SHIPPING');
    expect(ghn.createRequests.at(-1)).toMatchObject({ toWardName: 'P. Sài Gòn', toProvinceName: 'Hồ Chí Minh' });
    expect(await prisma.shipment.findUniqueOrThrow({ where: { orderId: order.id } })).toMatchObject({ status: 'CREATED' });
  });
});
