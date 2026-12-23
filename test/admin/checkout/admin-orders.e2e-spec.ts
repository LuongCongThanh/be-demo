import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { PrismaService } from '#src/infrastructure/database/prisma.service.js';
import { CatalogFixtures } from '../../support/catalog-fixtures.js';
import { CodOrderFixtures } from '../../support/cod-order-fixtures.js';
import { createTestApp } from '../../support/create-test-app.js';
import { TestAccounts, type TestAccount } from '../../support/test-accounts.js';
import { VoucherFixtures } from '../../support/voucher-fixtures.js';

const TEST_EMAIL_DOMAIN = '@admin-orders.e2e-test.local';
const TEST_CODE_PREFIX = 'E2AO';
const PHONE_PREFIX = '0999053';

describe('Admin — orders (e2e)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let accounts: TestAccounts;
  let catalog: CatalogFixtures;
  let vouchers: VoucherFixtures;
  let orders: CodOrderFixtures;
  let admin: TestAccount;
  let staff: TestAccount;
  let categoryId: string;

  beforeAll(async () => {
    const created = await createTestApp();
    app = created.app;
    prisma = created.moduleFixture.get(PrismaService);
    accounts = new TestAccounts(app, created.moduleFixture, TEST_EMAIL_DOMAIN);
    admin = await accounts.create('ADMIN');
    staff = await accounts.create('STAFF');
    catalog = new CatalogFixtures(app, prisma, admin.token, TEST_CODE_PREFIX);
    vouchers = new VoucherFixtures(prisma, TEST_CODE_PREFIX);
    orders = new CodOrderFixtures(app, prisma, PHONE_PREFIX);
    categoryId = await catalog.category();
  });

  afterAll(async () => {
    await orders.cleanup();
    await vouchers.cleanup();
    await catalog.cleanup();
    await accounts.cleanup();
    await app.close();
  });

  const server = () => app.getHttpServer();
  const auth = (token: string) => ({ Authorization: `Bearer ${token}` });

  async function variant(options: { price?: number; stock?: number } = {}) {
    const productId = await catalog.activeProduct(categoryId);
    return catalog.variant(productId, { price: options.price ?? 150_000, stock: options.stock ?? 10 });
  }

  describe('GET /admin/orders', () => {
    it('US-601 AC1: lists orders newest first with the agreed columns and filters them [TC-SORD-001]', async () => {
      const buyer = await accounts.create('CUSTOMER');
      const other = await accounts.create('CUSTOMER');
      const variantId = await variant();
      const phone = orders.phone();
      const first = await orders.place(buyer.token, [{ variantId, quantity: 1 }], { phone });
      const second = await orders.place(buyer.token, [{ variantId, quantity: 2 }], { phone });
      const third = await orders.place(other.token, [{ variantId, quantity: 1 }]);
      await prisma.order.update({ where: { id: first.id }, data: { status: 'CANCELLED', placedAt: new Date('2026-01-10T00:00:00Z') } });
      await prisma.order.update({ where: { id: third.id }, data: { paymentMethod: 'ONLINE' } });

      const mine = await request(server()).get(`/api/v1/admin/orders?customerId=${buyer.id}`).set(auth(staff.token)).expect(200);
      expect(mine.body.meta).toEqual({ page: 1, limit: 20, total: 2, totalPages: 1 });
      expect(mine.body.data.map((row: { id: string }) => row.id)).toEqual([second.id, first.id]);
      expect(mine.body.data[0]).toEqual({
        id: second.id,
        orderNumber: second.orderNumber,
        placedAt: expect.any(String),
        contactName: 'Buyer Orders Test',
        contactPhone: phone,
        total: 330_000,
        status: 'PLACED',
        paymentMethod: 'COD',
      });

      const ids = async (query: string) =>
        (await request(server()).get(`/api/v1/admin/orders?${query}`).set(auth(staff.token)).expect(200)).body.data.map(
          (row: { id: string }) => row.id,
        );
      expect(await ids(`customerId=${buyer.id}&status=CANCELLED`)).toEqual([first.id]);
      expect(await ids(`customerId=${other.id}&paymentMethod=ONLINE`)).toEqual([third.id]);
      expect(await ids(`customerId=${other.id}&paymentMethod=COD`)).toEqual([]);
      expect(await ids(`customerId=${buyer.id}&from=2026-01-01T00:00:00.000Z&to=2026-02-01T00:00:00.000Z`)).toEqual([first.id]);
      expect(await ids(`customerId=${buyer.id}&to=2026-01-10T00:00:00.000Z`)).toEqual([]);
      expect(await ids(`q=${second.orderNumber.toLowerCase()}`)).toEqual([second.id]);
      expect(await ids(`q=${phone}`)).toEqual([second.id, first.id]);
    });

    it('US-601 AC1: a bad limit, customerId, date or status is 400 [TC-SORD-001]', async () => {
      for (const query of ['limit=101', 'customerId=not-a-uuid', 'from=yesterday', 'status=UNKNOWN', 'paymentMethod=CASH']) {
        await request(server()).get(`/api/v1/admin/orders?${query}`).set(auth(staff.token)).expect(400);
      }
    });

    it('US-601, US-602, US-604: no token is 401, a Customer is 403, Staff and Admin read orders [TC-SORD-009]', async () => {
      const customer = await accounts.create('CUSTOMER');
      await request(server()).get('/api/v1/admin/orders').expect(401);
      await request(server()).get('/api/v1/admin/orders').set(auth(customer.token)).expect(403);
      await request(server()).get('/api/v1/admin/orders?limit=1').set(auth(staff.token)).expect(200);
      await request(server()).get('/api/v1/admin/orders?limit=1').set(auth(admin.token)).expect(200);
    });
  });

  describe('GET /admin/orders/:id', () => {
    it('US-602, US-604: returns the order as placed with its history, actor names and allowed actions [TC-SORD-002]', async () => {
      const buyer = await accounts.create('CUSTOMER');
      const variantId = await variant({ price: 200_000 });
      const placed = await orders.place(buyer.token, [{ variantId, quantity: 2 }]);
      await prisma.order.update({ where: { id: placed.id }, data: { status: 'CONFIRMED' } });
      await prisma.orderStatusHistory.create({
        data: { orderId: placed.id, fromStatus: 'PLACED', toStatus: 'CONFIRMED', transition: 'T6', actorType: 'STAFF', actorUserId: staff.id },
      });

      const res = await request(server()).get(`/api/v1/admin/orders/${placed.id}`).set(auth(staff.token)).expect(200);
      expect(res.body).toMatchObject({
        id: placed.id,
        orderNumber: placed.orderNumber,
        status: 'CONFIRMED',
        paymentMethod: 'COD',
        customerId: buyer.id,
        contactName: 'Buyer Orders Test',
        shippingProvinceCode: '79',
        shippingWardCode: '26734',
        shippingAddress: '123 Nguyen Hue',
        subtotal: 400_000,
        discount: 0,
        total: 400_000 + res.body.shippingFee,
        voucherCode: null,
        allowedActions: ['START_PACKING', 'CANCEL'],
        previousReturnedToSenderCount: 0,
      });
      expect(res.body.items).toEqual([
        expect.objectContaining({ unitPrice: 200_000, quantity: 2, lineTotal: 400_000, voucherDiscount: 0, sku: expect.any(String) }),
      ]);
      expect(res.body.statusHistory).toEqual([
        {
          fromStatus: 'PLACED',
          toStatus: 'CONFIRMED',
          transition: 'T6',
          actorType: 'STAFF',
          actorName: 'Nguyen Van A',
          reason: null,
          createdAt: expect.any(String),
        },
      ]);
    });

    it('US-602: an unknown id is 404 and a non-UUID id is 400 [TC-SORD-002]', async () => {
      const res = await request(server()).get('/api/v1/admin/orders/3f8b5c1e-2d4a-4b6c-9e7f-1a2b3c4d5e6f').set(auth(staff.token)).expect(404);
      expect(res.body.message).toBe('Order not found');
      await request(server()).get('/api/v1/admin/orders/not-a-uuid').set(auth(staff.token)).expect(400);
    });

    it('BR-ORD-11: a COD order counts only the other returned-to-sender orders of its phone [TC-SORD-005]', async () => {
      const buyer = await accounts.create('CUSTOMER');
      const variantId = await variant();
      const phone = orders.phone();
      const target = await orders.place(buyer.token, [{ variantId, quantity: 1 }], { phone });
      const returned = [
        await orders.place(buyer.token, [{ variantId, quantity: 1 }], { phone }),
        await orders.place(buyer.token, [{ variantId, quantity: 1 }], { phone }),
      ];
      const cancelled = await orders.place(buyer.token, [{ variantId, quantity: 1 }], { phone });
      const otherPhone = await orders.place(buyer.token, [{ variantId, quantity: 1 }]);
      await prisma.order.updateMany({
        where: { id: { in: [...returned.map(({ id }) => id), otherPhone.id] } },
        data: { status: 'RETURNED_TO_SENDER' },
      });
      await prisma.order.update({ where: { id: cancelled.id }, data: { status: 'CANCELLED' } });

      const detail = await request(server()).get(`/api/v1/admin/orders/${target.id}`).set(auth(staff.token)).expect(200);
      expect(detail.body.previousReturnedToSenderCount).toBe(2);
      expect(detail.body.allowedActions).toEqual(['CONFIRM', 'CANCEL']);

      await prisma.order.update({ where: { id: target.id }, data: { paymentMethod: 'ONLINE' } });
      const online = await request(server()).get(`/api/v1/admin/orders/${target.id}`).set(auth(staff.token)).expect(200);
      expect(online.body.previousReturnedToSenderCount).toBeNull();
      expect(online.body.allowedActions).toEqual([]);
    });
  });

  describe('POST /admin/orders/:id/confirm, /start-packing', () => {
    it('T6, T8, US-602 AC1: Staff confirms a COD order, then starts packing it [TC-SORD-003]', async () => {
      const buyer = await accounts.create('CUSTOMER');
      const placed = await orders.place(buyer.token, [{ variantId: await variant(), quantity: 1 }]);

      const confirmed = await request(server()).post(`/api/v1/admin/orders/${placed.id}/confirm`).set(auth(staff.token)).expect(200);
      expect(confirmed.body).toMatchObject({ status: 'CONFIRMED', allowedActions: ['START_PACKING', 'CANCEL'] });
      const packing = await request(server()).post(`/api/v1/admin/orders/${placed.id}/start-packing`).set(auth(admin.token)).expect(200);
      expect(packing.body).toMatchObject({ status: 'PACKING', allowedActions: ['CANCEL'] });
      expect(packing.body.statusHistory.map(({ transition }: { transition: string }) => transition)).toEqual(['T6', 'T8']);

      // Khách hàng không tự huỷ được nữa từ Đang đóng gói.
      await request(server()).post(`/api/v1/orders/${placed.orderNumber}/cancel`).set(auth(buyer.token)).expect(409);
    });

    it('T6, T8: a repeated or out-of-order move is 409 invalid_transition and the order stays as it is [TC-SORD-003]', async () => {
      const buyer = await accounts.create('CUSTOMER');
      const placed = await orders.place(buyer.token, [{ variantId: await variant(), quantity: 1 }]);
      const early = await request(server()).post(`/api/v1/admin/orders/${placed.id}/start-packing`).set(auth(staff.token)).expect(409);
      expect(early.body.code).toBe('invalid_transition');
      await request(server()).post(`/api/v1/admin/orders/${placed.id}/confirm`).set(auth(staff.token)).expect(200);
      await request(server()).post(`/api/v1/admin/orders/${placed.id}/confirm`).set(auth(staff.token)).expect(409);
      expect(await prisma.orderStatusHistory.count({ where: { orderId: placed.id } })).toBe(1);
      await request(server()).post('/api/v1/admin/orders/3f8b5c1e-2d4a-4b6c-9e7f-1a2b3c4d5e6f/confirm').set(auth(staff.token)).expect(404);
      const customer = await accounts.create('CUSTOMER');
      await request(server()).post(`/api/v1/admin/orders/${placed.id}/start-packing`).set(auth(customer.token)).expect(403);
      await request(server()).post(`/api/v1/admin/orders/${placed.id}/start-packing`).expect(401);
    });
  });

  describe('POST /admin/orders/confirm, /start-packing (bulk)', () => {
    it('US-602 AC2: one request confirms several orders and reports each one on its own [TC-SORD-004]', async () => {
      const buyer = await accounts.create('CUSTOMER');
      const variantId = await variant();
      const [a, b, c] = [
        await orders.place(buyer.token, [{ variantId, quantity: 1 }]),
        await orders.place(buyer.token, [{ variantId, quantity: 1 }]),
        await orders.place(buyer.token, [{ variantId, quantity: 1 }]),
      ];
      await prisma.order.update({ where: { id: b.id }, data: { status: 'CANCELLED' } });
      const missing = '3f8b5c1e-2d4a-4b6c-9e7f-1a2b3c4d5e6f';

      const res = await request(server())
        .post('/api/v1/admin/orders/confirm')
        .set(auth(staff.token))
        .send({ orderIds: [a.id, b.id, missing, c.id] })
        .expect(200);
      expect(res.body.results).toEqual([
        { orderId: a.id, ok: true, status: 'CONFIRMED' },
        { orderId: b.id, ok: false, error: { statusCode: 409, code: 'invalid_transition', message: expect.any(String) } },
        { orderId: missing, ok: false, error: { statusCode: 404, message: 'Order not found' } },
        { orderId: c.id, ok: true, status: 'CONFIRMED' },
      ]);

      const packing = await request(server())
        .post('/api/v1/admin/orders/start-packing')
        .set(auth(staff.token))
        .send({ orderIds: [a.id, c.id] })
        .expect(200);
      expect(packing.body.results.map(({ status }: { status: string }) => status)).toEqual(['PACKING', 'PACKING']);
    });

    it('US-602 AC2: no id, a duplicate id, more than 100 ids or a non-UUID id is 400 [TC-SORD-004]', async () => {
      const id = '3f8b5c1e-2d4a-4b6c-9e7f-1a2b3c4d5e6f';
      const many = Array.from({ length: 101 }, (_, i) => `3f8b5c1e-2d4a-4b6c-9e7f-${String(i).padStart(12, '0')}`);
      for (const orderIds of [[], [id, id], many, ['not-a-uuid']]) {
        await request(server()).post('/api/v1/admin/orders/confirm').set(auth(staff.token)).send({ orderIds }).expect(400);
      }
    });
  });

  describe('POST /admin/orders/:id/cancel', () => {
    it.each(['PLACED', 'CONFIRMED', 'PACKING'] as const)(
      'T7, T9, US-604 AC1: Staff cancels a %s COD order with a reason, stock and voucher use come back [TC-SORD-006]',
      async (status) => {
        const buyer = await accounts.create('CUSTOMER');
        const voucher = await vouchers.create(admin.id);
        const variantId = await variant({ stock: 10 });
        const placed = await orders.place(buyer.token, [{ variantId, quantity: 3 }], { voucherCode: voucher.code });
        await prisma.order.update({ where: { id: placed.id }, data: { status } });

        const res = await request(server())
          .post(`/api/v1/admin/orders/${placed.id}/cancel`)
          .set(auth(staff.token))
          .send({ reason: '  Khách đổi ý  ' })
          .expect(200);

        expect(res.body).toMatchObject({ status: 'CANCELLED', allowedActions: [] });
        expect(res.body.statusHistory.at(-1)).toMatchObject({
          transition: status === 'PACKING' ? 'T9' : 'T7',
          actorType: 'STAFF',
          actorName: 'Nguyen Van A',
          reason: 'Khách đổi ý',
        });
        expect(await prisma.inventory.findUniqueOrThrow({ where: { variantId } })).toMatchObject({ quantity: 10 });
        expect(await prisma.inventoryMovement.findMany({ where: { orderId: placed.id, type: 'CANCEL_RESTOCK' } })).toEqual([
          expect.objectContaining({ actorUserId: staff.id, quantityDelta: 3 }),
        ]);
        expect(await prisma.awaitingDispatchItem.count({ where: { orderId: placed.id } })).toBe(0);
        expect(await prisma.voucher.findUniqueOrThrow({ where: { id: voucher.id } })).toMatchObject({ usedCount: 0 });
      },
    );

    it.each(['PLACED', 'CONFIRMED', 'PACKING'] as const)(
      'T7, T9: a Staff cancel of a %s COD order moves its COD receivable to CANCELLED; confirm leaves it PENDING [TC-COD-004]',
      async (status) => {
        const buyer = await accounts.create('CUSTOMER');
        const variantId = await variant({ stock: 10 });
        const placed = await orders.place(buyer.token, [{ variantId, quantity: 1 }]);
        const confirmed = await orders.place(buyer.token, [{ variantId, quantity: 1 }]);
        await prisma.order.update({ where: { id: placed.id }, data: { status } });

        await request(server()).post(`/api/v1/admin/orders/${placed.id}/cancel`).set(auth(staff.token)).send({ reason: 'Hết hàng' }).expect(200);
        await request(server()).post(`/api/v1/admin/orders/${confirmed.id}/confirm`).set(auth(staff.token)).expect(200);

        expect(await prisma.codCollection.findUniqueOrThrow({ where: { orderId: placed.id } })).toMatchObject({
          status: 'CANCELLED',
          collectedAt: null,
        });
        expect(await prisma.codCollection.findUniqueOrThrow({ where: { orderId: confirmed.id } })).toMatchObject({ status: 'PENDING' });
      },
    );

    it('BR-ORD-05: cancelling puts every line of the order back, never a single line [TC-SORD-006]', async () => {
      const buyer = await accounts.create('CUSTOMER');
      const [first, second] = [await variant({ stock: 5 }), await variant({ stock: 5 })];
      const placed = await orders.place(buyer.token, [
        { variantId: first, quantity: 2 },
        { variantId: second, quantity: 1 },
      ]);
      await request(server())
        .post(`/api/v1/admin/orders/${placed.id}/cancel`)
        .set(auth(staff.token))
        .send({ reason: 'Hết hàng một dòng' })
        .expect(200);
      const levels = await prisma.inventory.findMany({ where: { variantId: { in: [first, second] } } });
      expect(levels.map(({ quantity }) => quantity)).toEqual([5, 5]);
      expect(await prisma.inventoryMovement.count({ where: { orderId: placed.id, type: 'CANCEL_RESTOCK' } })).toBe(2);
    });

    it('US-604 AC1: a missing, blank or too long reason is 400; SHIPPING and online orders are 409 [TC-SORD-006]', async () => {
      const buyer = await accounts.create('CUSTOMER');
      const placed = await orders.place(buyer.token, [{ variantId: await variant(), quantity: 1 }]);
      for (const body of [{}, { reason: '   ' }, { reason: 'x'.repeat(501) }]) {
        await request(server()).post(`/api/v1/admin/orders/${placed.id}/cancel`).set(auth(staff.token)).send(body).expect(400);
      }
      await prisma.order.update({ where: { id: placed.id }, data: { status: 'SHIPPING' } });
      const shipping = await request(server())
        .post(`/api/v1/admin/orders/${placed.id}/cancel`)
        .set(auth(staff.token))
        .send({ reason: 'x' })
        .expect(409);
      expect(shipping.body.code).toBe('invalid_transition');
      await prisma.order.update({ where: { id: placed.id }, data: { status: 'PLACED', paymentMethod: 'ONLINE' } });
      await request(server())
        .post(`/api/v1/admin/orders/${placed.id}/cancel`)
        .set(auth(staff.token))
        .send({ reason: 'x'.repeat(500) })
        .expect(409);
      expect(await prisma.inventoryMovement.count({ where: { orderId: placed.id, type: 'CANCEL_RESTOCK' } })).toBe(0);
    });
  });

  describe('audit', () => {
    it('US-602, US-604: every confirm, start-packing and cancel writes an audit row with actor, before and after [TC-SORD-007]', async () => {
      const buyer = await accounts.create('CUSTOMER');
      const placed = await orders.place(buyer.token, [{ variantId: await variant(), quantity: 1 }]);
      await request(server()).post(`/api/v1/admin/orders/${placed.id}/confirm`).set(auth(staff.token)).expect(200);
      await request(server()).post(`/api/v1/admin/orders/${placed.id}/start-packing`).set(auth(staff.token)).expect(200);
      await request(server())
        .post(`/api/v1/admin/orders/${placed.id}/cancel`)
        .set(auth(admin.token))
        .send({ reason: 'Không liên lạc được' })
        .expect(200);

      const rows = await prisma.auditLog.findMany({ where: { entityType: 'order', entityId: placed.id }, orderBy: { createdAt: 'asc' } });
      expect(rows.map(({ actorUserId, action, before, after, reason }) => ({ actorUserId, action, before, after, reason }))).toEqual([
        { actorUserId: staff.id, action: 'order.confirm', before: { status: 'PLACED' }, after: { status: 'CONFIRMED' }, reason: null },
        { actorUserId: staff.id, action: 'order.start-packing', before: { status: 'CONFIRMED' }, after: { status: 'PACKING' }, reason: null },
        {
          actorUserId: admin.id,
          action: 'order.cancel',
          before: { status: 'PACKING' },
          after: { status: 'CANCELLED' },
          reason: 'Không liên lạc được',
        },
      ]);
      const history = await prisma.orderStatusHistory.findMany({ where: { orderId: placed.id }, orderBy: { createdAt: 'asc' } });
      expect(history.map(({ transition, actorType, actorUserId }) => [transition, actorType, actorUserId])).toEqual([
        ['T6', 'STAFF', staff.id],
        ['T8', 'STAFF', staff.id],
        ['T9', 'STAFF', admin.id],
      ]);
    });
  });
});
