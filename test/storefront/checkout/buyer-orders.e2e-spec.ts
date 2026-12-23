import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { PrismaService } from '#src/infrastructure/database/prisma.service.js';
import { CatalogFixtures } from '../../support/catalog-fixtures.js';
import { CodOrderFixtures } from '../../support/cod-order-fixtures.js';
import { createTestApp } from '../../support/create-test-app.js';
import { TestAccounts, type TestAccount } from '../../support/test-accounts.js';
import { VoucherFixtures } from '../../support/voucher-fixtures.js';

const TEST_EMAIL_DOMAIN = '@buyer-orders.e2e-test.local';
const TEST_CODE_PREFIX = 'E2BO';
const PHONE_PREFIX = '0999030';

describe('Storefront — buyer orders (e2e)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let accounts: TestAccounts;
  let catalog: CatalogFixtures;
  let vouchers: VoucherFixtures;
  let orders: CodOrderFixtures;
  let admin: TestAccount;
  let categoryId: string;

  beforeAll(async () => {
    const created = await createTestApp();
    app = created.app;
    prisma = created.moduleFixture.get(PrismaService);
    accounts = new TestAccounts(app, created.moduleFixture, TEST_EMAIL_DOMAIN);
    admin = await accounts.create('ADMIN');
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
    return { productId, variantId: await catalog.variant(productId, { price: options.price ?? 150_000, stock: options.stock ?? 10 }) };
  }

  describe('GET /me/orders', () => {
    it('US-402 AC1: lists only my orders newest first, pages them and filters by status [TC-ORD-001]', async () => {
      const buyer = await accounts.create('CUSTOMER');
      const other = await accounts.create('CUSTOMER');
      const { variantId } = await variant();
      const first = await orders.place(buyer.token, [{ variantId, quantity: 1 }]);
      const second = await orders.place(buyer.token, [{ variantId, quantity: 2 }]);
      await orders.place(other.token, [{ variantId, quantity: 1 }]);
      await prisma.order.update({ where: { id: first.id }, data: { status: 'CANCELLED' } });

      const all = await request(server()).get('/api/v1/me/orders').set(auth(buyer.token)).expect(200);
      expect(all.body.meta).toEqual({ page: 1, limit: 20, total: 2, totalPages: 1 });
      expect(all.body.data.map((row: { orderNumber: string }) => row.orderNumber)).toEqual([second.orderNumber, first.orderNumber]);
      expect(all.body.data[0]).toEqual({
        orderNumber: second.orderNumber,
        status: 'PLACED',
        paymentMethod: 'COD',
        total: 330_000,
        itemCount: 1,
        placedAt: expect.any(String),
      });

      const page2 = await request(server()).get('/api/v1/me/orders?page=2&limit=1').set(auth(buyer.token)).expect(200);
      expect(page2.body.data.map((row: { orderNumber: string }) => row.orderNumber)).toEqual([first.orderNumber]);
      expect(page2.body.meta).toEqual({ page: 2, limit: 1, total: 2, totalPages: 2 });

      const cancelled = await request(server()).get('/api/v1/me/orders?status=CANCELLED').set(auth(buyer.token)).expect(200);
      expect(cancelled.body.data.map((row: { orderNumber: string }) => row.orderNumber)).toEqual([first.orderNumber]);
    });

    it('US-402: no token is 401, Staff is 403, a bad limit or status is 400 [TC-ORD-001]', async () => {
      const staff = await accounts.create('STAFF');
      const buyer = await accounts.create('CUSTOMER');
      await request(server()).get('/api/v1/me/orders').expect(401);
      await request(server()).get('/api/v1/me/orders').set(auth(staff.token)).expect(403);
      await request(server()).get('/api/v1/me/orders?limit=101').set(auth(buyer.token)).expect(400);
      await request(server()).get('/api/v1/me/orders?status=LOST').set(auth(buyer.token)).expect(400);
    });
  });

  describe('GET /orders/:code', () => {
    it('BR-ORD-02: shows lines as placed even after the product is renamed and repriced [TC-ORD-002]', async () => {
      const buyer = await accounts.create('CUSTOMER');
      const voucher = await vouchers.create(admin.id);
      const { productId, variantId } = await variant({ price: 200_000 });
      const placedVariant = await prisma.productVariant.findUniqueOrThrow({
        where: { id: variantId },
        select: { sku: true, product: { select: { name: true } }, size: { select: { name: true } }, color: { select: { name: true } } },
      });
      const placed = await orders.place(buyer.token, [{ variantId, quantity: 2 }], { voucherCode: voucher.code.toLowerCase() });

      await prisma.product.update({ where: { id: productId }, data: { name: `${TEST_CODE_PREFIX} renamed` } });
      await prisma.productVariant.update({ where: { id: variantId }, data: { price: 999_000n } });

      const detail = await request(server()).get(`/api/v1/orders/${placed.orderNumber}`).set(auth(buyer.token)).expect(200);
      expect(detail.body).toMatchObject({
        orderNumber: placed.orderNumber,
        status: 'PLACED',
        paymentMethod: 'COD',
        contactName: 'Buyer Orders Test',
        shippingProvinceCode: '79',
        shippingWardCode: '26734',
        shippingAddress: '123 Nguyen Hue',
        subtotal: 400_000,
        discount: 10_000,
        voucherCode: voucher.code,
      });
      expect(detail.body.total).toBe(400_000 - 10_000 + detail.body.shippingFee);
      expect(detail.body.items).toEqual([
        {
          productName: placedVariant.product.name,
          sku: placedVariant.sku,
          sizeName: placedVariant.size.name,
          colorName: placedVariant.color.name,
          listPrice: 200_000,
          unitPrice: 200_000,
          quantity: 2,
          lineTotal: 400_000,
          voucherDiscount: 10_000,
        },
      ]);
    });

    it("US-402: another account's order and an unknown code are the same 404 [TC-ORD-003]", async () => {
      const owner = await accounts.create('CUSTOMER');
      const stranger = await accounts.create('CUSTOMER');
      const { variantId } = await variant();
      const placed = await orders.place(owner.token, [{ variantId, quantity: 1 }]);

      const foreign = await request(server()).get(`/api/v1/orders/${placed.orderNumber}`).set(auth(stranger.token)).expect(404);
      const unknown = await request(server()).get('/api/v1/orders/FS0000-NOPE00').set(auth(stranger.token)).expect(404);
      expect(foreign.body.message).toBe('Order not found');
      expect(unknown.body.message).toBe(foreign.body.message);
      expect(Object.keys(foreign.body).sort()).toEqual(Object.keys(unknown.body).sort());
    });

    it('US-402: a lower-case code and a legacy order without an account are 404 too [TC-ORD-003]', async () => {
      const owner = await accounts.create('CUSTOMER');
      const { variantId } = await variant();
      const placed = await orders.place(owner.token, [{ variantId, quantity: 1 }]);
      const legacy = await orders.place(owner.token, [{ variantId, quantity: 1 }]);
      await prisma.order.update({ where: { id: legacy.id }, data: { userId: null } });

      await request(server()).get(`/api/v1/orders/${placed.orderNumber.toLowerCase()}`).set(auth(owner.token)).expect(404);
      const unlinked = await request(server()).get(`/api/v1/orders/${legacy.orderNumber}`).set(auth(owner.token)).expect(404);
      expect(unlinked.body.message).toBe('Order not found');
    });
  });

  describe('POST /orders/:code/cancel', () => {
    const cancel = (code: string, token: string) => request(server()).post(`/api/v1/orders/${code}/cancel`).set(auth(token));

    it.each(['PLACED', 'CONFIRMED'] as const)(
      'T7: a Customer cancels a %s COD order and one T7 history row is written [TC-ORD-004]',
      async (status) => {
        const buyer = await accounts.create('CUSTOMER');
        const { variantId } = await variant();
        const placed = await orders.place(buyer.token, [{ variantId, quantity: 1 }]);
        await prisma.order.update({ where: { id: placed.id }, data: { status } });

        const response = await cancel(placed.orderNumber, buyer.token).expect(200);

        expect(response.body).toMatchObject({
          orderNumber: placed.orderNumber,
          status: 'CANCELLED',
          items: [expect.objectContaining({ quantity: 1 })],
        });
        expect(await prisma.orderStatusHistory.findMany({ where: { orderId: placed.id } })).toEqual([
          expect.objectContaining({
            fromStatus: status,
            toStatus: 'CANCELLED',
            transition: 'T7',
            actorType: 'BUYER',
            actorUserId: buyer.id,
            reason: null,
          }),
        ]);
      },
    );

    it('T7: a Customer cancel moves the COD receivable of the order to CANCELLED; a refused cancel leaves it PENDING [TC-COD-003]', async () => {
      const buyer = await accounts.create('CUSTOMER');
      const { variantId } = await variant();
      const placed = await orders.place(buyer.token, [{ variantId, quantity: 1 }]);
      const packing = await orders.place(buyer.token, [{ variantId, quantity: 1 }]);
      await prisma.order.update({ where: { id: packing.id }, data: { status: 'PACKING' } });

      await cancel(placed.orderNumber, buyer.token).expect(200);
      await cancel(packing.orderNumber, buyer.token).expect(409);

      expect(await prisma.codCollection.findUniqueOrThrow({ where: { orderId: placed.id } })).toMatchObject({
        status: 'CANCELLED',
        collectedAt: null,
      });
      expect(await prisma.codCollection.findUniqueOrThrow({ where: { orderId: packing.id } })).toMatchObject({ status: 'PENDING' });
    });

    it.each(['PACKING', 'SHIPPING', 'CANCELLED'] as const)(
      'US-403 AC2: a %s order is 409 invalid_transition and stays unchanged [TC-ORD-004]',
      async (status) => {
        const buyer = await accounts.create('CUSTOMER');
        const { variantId } = await variant({ stock: 10 });
        const placed = await orders.place(buyer.token, [{ variantId, quantity: 2 }]);
        await prisma.order.update({ where: { id: placed.id }, data: { status } });

        const response = await cancel(placed.orderNumber, buyer.token).expect(409);

        expect(response.body).toMatchObject({ code: 'invalid_transition', message: `Order cannot be cancelled in status ${status}` });
        expect(await prisma.order.findUniqueOrThrow({ where: { id: placed.id } })).toMatchObject({ status });
        expect(await prisma.inventory.findUniqueOrThrow({ where: { variantId } })).toMatchObject({ quantity: 8 });
        expect(await prisma.orderStatusHistory.count({ where: { orderId: placed.id } })).toBe(0);
      },
    );

    it('BR-INV-07, BR-VCH-08: cancelling puts stock back with CANCEL_RESTOCK and gives the voucher use back [TC-ORD-005]', async () => {
      const buyer = await accounts.create('CUSTOMER');
      const voucher = await vouchers.create(admin.id, { perBuyerLimit: 1, totalLimit: 5 });
      const a = await variant({ stock: 10 });
      const b = await variant({ stock: 4 });
      const placed = await orders.place(
        buyer.token,
        [
          { variantId: a.variantId, quantity: 3 },
          { variantId: b.variantId, quantity: 1 },
        ],
        { voucherCode: voucher.code },
      );
      expect(await prisma.voucher.findUniqueOrThrow({ where: { id: voucher.id } })).toMatchObject({ usedCount: 1 });

      await cancel(placed.orderNumber, buyer.token).expect(200);

      expect(await prisma.inventory.findUniqueOrThrow({ where: { variantId: a.variantId } })).toMatchObject({ quantity: 10 });
      expect(await prisma.inventory.findUniqueOrThrow({ where: { variantId: b.variantId } })).toMatchObject({ quantity: 4 });
      const restock = await prisma.inventoryMovement.findMany({ where: { orderId: placed.id, type: 'CANCEL_RESTOCK' } });
      expect(
        restock.map(({ variantId, quantityDelta, beforeQuantity, afterQuantity }) => ({ variantId, quantityDelta, beforeQuantity, afterQuantity })),
      ).toEqual(
        expect.arrayContaining([
          { variantId: a.variantId, quantityDelta: 3, beforeQuantity: 7, afterQuantity: 10 },
          { variantId: b.variantId, quantityDelta: 1, beforeQuantity: 3, afterQuantity: 4 },
        ]),
      );
      expect(restock).toHaveLength(2);
      expect(await prisma.awaitingDispatchItem.count({ where: { orderId: placed.id } })).toBe(0);
      expect(await prisma.voucher.findUniqueOrThrow({ where: { id: voucher.id } })).toMatchObject({ usedCount: 0 });
      expect(await prisma.voucherUsage.findFirstOrThrow({ where: { orderId: placed.id } })).toMatchObject({ releasedAt: expect.any(Date) });

      // perBuyerLimit 1: the released use no longer counts, so the same buyer can use the voucher again.
      await orders.place(buyer.token, [{ variantId: a.variantId, quantity: 1 }], { voucherCode: voucher.code });
      expect(await prisma.voucher.findUniqueOrThrow({ where: { id: voucher.id } })).toMatchObject({ usedCount: 1 });
    });

    it('BR-VCH-08: a use of a voucher that is now expired, inactive and at its total limit is given back [TC-ORD-005]', async () => {
      const buyer = await accounts.create('CUSTOMER');
      const next = await accounts.create('CUSTOMER');
      const voucher = await vouchers.create(admin.id, { totalLimit: 1 });
      const { variantId } = await variant({ stock: 10 });
      const placed = await orders.place(buyer.token, [{ variantId, quantity: 1 }], { voucherCode: voucher.code });
      await prisma.voucher.update({ where: { id: voucher.id }, data: { isActive: false, endsAt: new Date(Date.now() - 1000) } });

      await cancel(placed.orderNumber, buyer.token).expect(200);

      expect(await prisma.voucher.findUniqueOrThrow({ where: { id: voucher.id } })).toMatchObject({ usedCount: 0 });
      expect(await prisma.voucherUsage.findFirstOrThrow({ where: { orderId: placed.id } })).toMatchObject({ releasedAt: expect.any(Date) });

      // The total limit 1 is free again: once the voucher is live, another buyer can use it.
      await prisma.voucher.update({ where: { id: voucher.id }, data: { isActive: true, endsAt: new Date(Date.now() + 86_400_000) } });
      await orders.place(next.token, [{ variantId, quantity: 1 }], { voucherCode: voucher.code });
      expect(await prisma.voucher.findUniqueOrThrow({ where: { id: voucher.id } })).toMatchObject({ usedCount: 1 });
    });

    it("another Customer's cancel is 404 and the order, stock and voucher stay as they are [TC-ORD-006]", async () => {
      const owner = await accounts.create('CUSTOMER');
      const stranger = await accounts.create('CUSTOMER');
      const voucher = await vouchers.create(admin.id);
      const { variantId } = await variant({ stock: 10 });
      const placed = await orders.place(owner.token, [{ variantId, quantity: 2 }], { voucherCode: voucher.code });

      const foreign = await cancel(placed.orderNumber, stranger.token).expect(404);

      expect(foreign.body.message).toBe('Order not found');
      expect(await prisma.order.findUniqueOrThrow({ where: { id: placed.id } })).toMatchObject({ status: 'PLACED' });
      expect(await prisma.inventory.findUniqueOrThrow({ where: { variantId } })).toMatchObject({ quantity: 8 });
      expect(await prisma.voucher.findUniqueOrThrow({ where: { id: voucher.id } })).toMatchObject({ usedCount: 1 });
      await cancel(placed.orderNumber, owner.token).expect(200);
    });

    it('US-403: no token is 401 and Staff is 403 [TC-ORD-006]', async () => {
      const staff = await accounts.create('STAFF');
      await request(server()).post('/api/v1/orders/FS0000-NOPE00/cancel').expect(401);
      await cancel('FS0000-NOPE00', staff.token).expect(403);
    });
  });
});
