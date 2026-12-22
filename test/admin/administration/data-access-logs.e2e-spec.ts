import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { PrismaService } from '#src/infrastructure/database/prisma.service.js';
import { CatalogFixtures } from '../../support/catalog-fixtures.js';
import { CodOrderFixtures } from '../../support/cod-order-fixtures.js';
import { createTestApp } from '../../support/create-test-app.js';
import { TestAccounts, type TestAccount } from '../../support/test-accounts.js';

const TEST_EMAIL_DOMAIN = '@data-access-logs.e2e-test.local';
const TEST_CODE_PREFIX = 'E2DA';
const PHONE_PREFIX = '0999116';

/** Lịch sử truy cập dữ liệu cá nhân (CMP-07, US-1102, Ticket 116): điểm ghi ở `user-profile`, `checkout` và route đọc. */
describe('Admin — data access logs (e2e)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let accounts: TestAccounts;
  let catalog: CatalogFixtures;
  let orders: CodOrderFixtures;
  let admin: TestAccount;
  let buyer: TestAccount;
  let order: { id: string; orderNumber: string };
  let orderPhone: string;

  beforeAll(async () => {
    const created = await createTestApp();
    app = created.app;
    prisma = created.moduleFixture.get(PrismaService);
    accounts = new TestAccounts(app, created.moduleFixture, TEST_EMAIL_DOMAIN);
    admin = await accounts.create('ADMIN');
    buyer = await accounts.create('CUSTOMER');
    catalog = new CatalogFixtures(app, prisma, admin.token, TEST_CODE_PREFIX);
    orders = new CodOrderFixtures(app, prisma, PHONE_PREFIX);
    const productId = await catalog.activeProduct(await catalog.category());
    const variantId = await catalog.variant(productId, { price: 150_000, stock: 20 });
    orderPhone = orders.phone();
    order = await orders.place(buyer.token, [{ variantId, quantity: 1 }], { phone: orderPhone });
  });

  afterAll(async () => {
    await orders.cleanup();
    await catalog.cleanup();
    // TC-DAL-004 khoá/mở khoá một Khách hàng test: Lần khoá giữ FK tới cả người bị khoá và người khoá.
    const users = await prisma.user.findMany({ where: { email: { endsWith: TEST_EMAIL_DOMAIN } }, select: { id: true } });
    const ids = users.map(({ id }) => id);
    await prisma.accountDisablement.deleteMany({ where: { OR: [{ userId: { in: ids } }, { disabledBy: { in: ids } }] } });
    await accounts.cleanup();
    await app.close();
  });

  const server = () => app.getHttpServer();
  const auth = (token: string) => ({ Authorization: `Bearer ${token}` });
  const get = (path: string, token: string) => request(server()).get(`/api/v1${path}`).set(auth(token));
  const rowsOf = (staffUserId: string) => prisma.dataAccessLog.findMany({ where: { staffUserId }, orderBy: [{ createdAt: 'asc' }, { id: 'asc' }] });

  describe('recording points', () => {
    it('CMP-07 US-1102 AC1: opening a customer detail records one VIEW_CUSTOMER row naming the viewer [TC-DAL-001]', async () => {
      const staff = await accounts.create('STAFF');

      await get(`/admin/customers/${buyer.id}`, staff.token).expect(200);

      expect(await rowsOf(staff.id)).toMatchObject([{ action: 'VIEW_CUSTOMER', subjectUserId: buyer.id, orderId: null, queryHmac: null }]);
    });

    it('CMP-07 US-1102 AC1: opening an order detail records one VIEW_ORDER row, also for an Admin viewer [TC-DAL-002]', async () => {
      const staff = await accounts.create('STAFF');
      const viewer = await accounts.create('ADMIN');

      await get(`/admin/orders/${order.id}`, staff.token).expect(200);
      await get(`/admin/orders/${order.id}`, viewer.token).expect(200);

      expect(await rowsOf(staff.id)).toMatchObject([{ action: 'VIEW_ORDER', orderId: order.id }]);
      expect(await rowsOf(viewer.id)).toMatchObject([{ action: 'VIEW_ORDER', orderId: order.id }]);
    });

    it('CMP-07 US-1102 AC1: searching customers and orders by phone records SEARCH_BY_PHONE rows [TC-DAL-003]', async () => {
      const staff = await accounts.create('STAFF');

      await get(`/admin/customers?q=${orderPhone}`, staff.token).expect(200);
      const found = await get(`/admin/orders?q=${orderPhone}`, staff.token).expect(200);

      expect(found.body.data.map((row: { id: string }) => row.id)).toEqual([order.id]);
      expect((await rowsOf(staff.id)).map(({ action }) => action)).toEqual(['SEARCH_BY_PHONE', 'SEARCH_BY_PHONE']);
    });

    it('CMP-07 US-1102 AC2: the order list, an order number or email search, disable, enable and confirm record nothing [TC-DAL-004]', async () => {
      const staff = await accounts.create('STAFF');
      const target = await accounts.create('CUSTOMER');

      await get('/admin/orders', staff.token).expect(200);
      await get(`/admin/orders?q=${order.orderNumber}`, staff.token).expect(200);
      await get(`/admin/orders?customerId=${buyer.id}`, staff.token).expect(200);
      await get(`/admin/customers?q=${encodeURIComponent(target.email)}`, staff.token).expect(200);
      await get('/admin/customers', staff.token).expect(200);
      await request(server()).post(`/api/v1/admin/customers/${target.id}/disable`).set(auth(staff.token)).send({ reason: 'test' }).expect(200);
      await request(server()).post(`/api/v1/admin/customers/${target.id}/enable`).set(auth(staff.token)).expect(200);
      await request(server()).post(`/api/v1/admin/orders/${order.id}/confirm`).set(auth(staff.token)).expect(200);

      expect(await rowsOf(staff.id)).toEqual([]);
    });

    it('CMP-07: a phone search stores only the HMAC; no column holds the raw phone [TC-DAL-005]', async () => {
      const staff = await accounts.create('STAFF');
      const spaced = `${orderPhone.slice(0, 4)} ${orderPhone.slice(4, 7)}-${orderPhone.slice(7)}`;

      await get(`/admin/orders?q=${orderPhone}`, staff.token).expect(200);
      await get(`/admin/customers?q=${encodeURIComponent(spaced)}`, staff.token).expect(200);

      const rows = await rowsOf(staff.id);
      expect(rows).toHaveLength(2);
      expect(rows[0]!.queryHmac).toMatch(/^[0-9a-f]{64}$/);
      expect(rows[1]!.queryHmac).toBe(rows[0]!.queryHmac);
      expect(rows).toMatchObject([
        { subjectUserId: null, orderId: null, ipHmac: null },
        { subjectUserId: null, orderId: null, ipHmac: null },
      ]);
      expect(JSON.stringify(rows)).not.toContain(orderPhone.slice(1));
    });

    it('CMP-07: an order row points to the order and the account that placed it; a legacy order to no account [TC-DAL-006]', async () => {
      const staff = await accounts.create('STAFF');
      const legacy = await orders.place(buyer.token, [{ variantId: await firstVariantOf(order.id), quantity: 1 }]);
      await prisma.order.update({ where: { id: legacy.id }, data: { userId: null } });

      await get(`/admin/orders/${order.id}`, staff.token).expect(200);
      await get(`/admin/orders/${legacy.id}`, staff.token).expect(200);
      await get(`/admin/customers/${buyer.id}`, staff.token).expect(200);

      expect(await rowsOf(staff.id)).toMatchObject([
        { action: 'VIEW_ORDER', orderId: order.id, subjectUserId: buyer.id },
        { action: 'VIEW_ORDER', orderId: legacy.id, subjectUserId: null },
        { action: 'VIEW_CUSTOMER', orderId: null, subjectUserId: buyer.id },
      ]);
    });

    it('CMP-07: the row exists as soon as the response returns; a missing order records nothing [TC-DAL-007]', async () => {
      const staff = await accounts.create('STAFF');

      await get(`/admin/orders/${order.id}`, staff.token).expect(200);
      expect(await rowsOf(staff.id)).toHaveLength(1);

      await get('/admin/orders/00000000-0000-0000-0000-000000000000', staff.token).expect(404);
      expect(await rowsOf(staff.id)).toHaveLength(1);
    });

    it('CMP-07: each view is its own row [TC-DAL-008]', async () => {
      const staff = await accounts.create('STAFF');

      await get(`/admin/customers/${buyer.id}`, staff.token).expect(200);
      await get(`/admin/customers/${buyer.id}`, staff.token).expect(200);

      expect(await rowsOf(staff.id)).toHaveLength(2);
    });
  });

  describe('GET /admin/data-access-logs', () => {
    it('CMP-07 US-1102: Admin lists rows newest first and filters by viewer, action, customer, order and time [TC-DAL-009]', async () => {
      const staff = await accounts.create('STAFF');
      await get(`/admin/customers/${buyer.id}`, staff.token).expect(200);
      await get(`/admin/orders/${order.id}`, staff.token).expect(200);
      await get(`/admin/orders?q=${orderPhone}`, staff.token).expect(200);
      // Thời điểm cố định, cách nhau một ngày: thứ tự và lọc `from`/`to` không phụ thuộc độ phân giải đồng hồ.
      for (const [index, row] of (await rowsOf(staff.id)).entries()) {
        await prisma.dataAccessLog.update({ where: { id: row.id }, data: { createdAt: new Date(Date.UTC(2026, 0, 1 + index)) } });
      }
      const [viewCustomer, viewOrder, search] = await rowsOf(staff.id);
      const list = (query: string) => get(`/admin/data-access-logs?staffUserId=${staff.id}${query}`, admin.token).expect(200);

      const all = await list('');
      expect(all.body.meta).toEqual({ page: 1, limit: 20, total: 3, totalPages: 1 });
      expect(all.body.data.map((row: { id: string }) => row.id)).toEqual([search!.id, viewOrder!.id, viewCustomer!.id]);
      expect(all.body.data[1]).toEqual({
        id: viewOrder!.id,
        staffUserId: staff.id,
        action: 'VIEW_ORDER',
        subjectUserId: buyer.id,
        orderId: order.id,
        createdAt: viewOrder!.createdAt.toISOString(),
      });
      expect((await list('&action=SEARCH_BY_PHONE')).body.data.map((row: { id: string }) => row.id)).toEqual([search!.id]);
      expect((await list(`&subjectUserId=${buyer.id}`)).body.data).toHaveLength(2);
      expect((await list(`&orderId=${order.id}`)).body.data.map((row: { id: string }) => row.id)).toEqual([viewOrder!.id]);
      const at = search!.createdAt.toISOString();
      expect((await list(`&from=${at}`)).body.data.map((row: { id: string }) => row.id)).toEqual([search!.id]);
      expect((await list(`&to=${at}`)).body.data).toHaveLength(2);
      await get('/admin/data-access-logs?action=DELETE', admin.token).expect(400);
    });

    it('CMP-07 US-1102: a Quản lý shop gets 403, a customer 403 and no token 401 [TC-DAL-010]', async () => {
      const staff = await accounts.create('STAFF');

      await get('/admin/data-access-logs', staff.token).expect(403);
      await get('/admin/data-access-logs', buyer.token).expect(403);
      await request(server()).get('/api/v1/admin/data-access-logs').expect(401);
    });

    it('CMP-07: rows carry no queryHmac or ipHmac [TC-DAL-011]', async () => {
      const staff = await accounts.create('STAFF');
      await get(`/admin/orders?q=${orderPhone}`, staff.token).expect(200);

      const res = await get(`/admin/data-access-logs?staffUserId=${staff.id}`, admin.token).expect(200);

      expect(Object.keys(res.body.data[0]).sort()).toEqual(['action', 'createdAt', 'id', 'orderId', 'staffUserId', 'subjectUserId']);
      expect(JSON.stringify(res.body)).not.toContain((await rowsOf(staff.id))[0]!.queryHmac);
    });

    it('CMP-07: reading the log records no row [TC-DAL-012]', async () => {
      const reader = await accounts.create('ADMIN');

      await get('/admin/data-access-logs', reader.token).expect(200);
      await get(`/admin/data-access-logs?subjectUserId=${buyer.id}`, reader.token).expect(200);

      expect(await rowsOf(reader.id)).toEqual([]);
    });
  });

  async function firstVariantOf(orderId: string): Promise<string> {
    const item = await prisma.orderItem.findFirstOrThrow({ where: { orderId }, select: { variantId: true } });
    return item.variantId;
  }
});
