import { randomUUID } from 'node:crypto';
import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { PrismaService } from '#src/infrastructure/database/prisma.service.js';
import { CatalogFixtures } from '../../support/catalog-fixtures.js';
import { createTestApp } from '../../support/create-test-app.js';
import { TestAccounts } from '../../support/test-accounts.js';
import { VoucherFixtures } from '../../support/voucher-fixtures.js';

const TEST_EMAIL_DOMAIN = '@checkout-cod.e2e-test.local';
const TEST_CODE_PREFIX = 'E2CO';
const IDEMPOTENCY_PREFIX = 'cod-checkout-e2e-';

describe('Checkout — COD (e2e)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let accounts: TestAccounts;
  let catalog: CatalogFixtures;
  let vouchers: VoucherFixtures;
  let adminId: string;
  let adminToken: string;
  let customerToken: string;
  let customerId: string;
  let categoryId: string;
  let colorId: string;
  let sizeId: string;
  const quoteIds: string[] = [];
  /** Customers whose carts this spec creates: cart_items block deleting the Variants. */
  const cartOwners: string[] = [];

  beforeAll(async () => {
    const created = await createTestApp();
    app = created.app;
    prisma = created.moduleFixture.get(PrismaService);
    accounts = new TestAccounts(app, created.moduleFixture, TEST_EMAIL_DOMAIN);

    const admin = await accounts.create('ADMIN');
    adminId = admin.id;
    adminToken = admin.token;
    const customer = await accounts.create('CUSTOMER');
    customerId = customer.id;
    customerToken = customer.token;

    catalog = new CatalogFixtures(app, prisma, admin.token, TEST_CODE_PREFIX);
    vouchers = new VoucherFixtures(prisma, TEST_CODE_PREFIX);
    categoryId = await catalog.category();
    colorId = await catalog.color();
    sizeId = await catalog.size();
  });

  afterAll(async () => {
    // TC-SET-007 sửa Cấu hình vận hành: xoá để spec sau đọc lại giá trị mặc định (FK `updated_by` → users).
    await prisma.setting.deleteMany();
    const orders = await prisma.order.findMany({
      where: { contactPhone: { startsWith: '0999000' } },
      select: { id: true },
    });
    const orderIds = orders.map(({ id }) => id);
    await prisma.inventoryMovement.deleteMany({ where: { orderId: { in: orderIds } } });
    await prisma.awaitingDispatchItem.deleteMany({ where: { orderId: { in: orderIds } } });
    await prisma.voucherUsage.deleteMany({ where: { orderId: { in: orderIds } } });
    await vouchers.cleanup();
    await prisma.orderItem.deleteMany({ where: { orderId: { in: orderIds } } });
    await prisma.codCollection.deleteMany({ where: { orderId: { in: orderIds } } });
    await prisma.orderFlag.deleteMany({ where: { orderId: { in: orderIds } } });
    await prisma.order.deleteMany({ where: { id: { in: orderIds } } });
    await prisma.idempotencyKey.deleteMany({
      where: { scope: 'checkout.place-order', key: { startsWith: IDEMPOTENCY_PREFIX } },
    });
    await prisma.checkoutQuote.deleteMany({ where: { id: { in: quoteIds } } });
    await prisma.cart.deleteMany({ where: { userId: { in: cartOwners } } });
    await catalog.cleanup();
    await accounts.cleanup();
    await app.close();
  });

  const server = () => app.getHttpServer();
  const auth = (token: string) => ({ Authorization: `Bearer ${token}` });
  /** COD placement by `token`'s Customer (default: the suite Customer). */
  const place = (token = customerToken) => request(server()).post('/api/v1/checkout/orders/COD').set(auth(token));

  async function createVariant(price = 150_000) {
    const productId = await catalog.activeProduct(categoryId);
    return catalog.variant(productId, { price, sizeId, colorId, stock: 5 });
  }

  function quoteBody(variantId: string, phone = '09990001234') {
    return {
      items: [{ variantId, quantity: 2 }],
      contactName: 'Checkout Test',
      contactPhone: phone,
      shippingProvinceCode: '79',
      shippingWardCode: '26740',
      shippingAddress: '123 Nguyen Hue',
    };
  }

  async function createQuote(variantId: string, token = customerToken) {
    const response = await request(server()).post('/api/v1/checkout/quote').set(auth(token)).send(quoteBody(variantId)).expect(201);
    quoteIds.push(response.body.quoteId as string);
    return response.body as { quoteId: string; total: number; expiresAt: string };
  }

  it('BR-ORD-04: a quote with a missing, unknown or dropped province or ward, or a ward of another province, is 400 and stores no quote [TC-ADM-007]', async () => {
    const variantId = await createVariant();
    const before = await prisma.checkoutQuote.count({ where: { userId: customerId } });

    for (const missing of ['shippingProvinceCode', 'shippingWardCode']) {
      const { body } = await request(server())
        .post('/api/v1/checkout/quote')
        .set(auth(customerToken))
        .send({ ...quoteBody(variantId), [missing]: undefined })
        .expect(400);
      expect(JSON.stringify(body.message)).toContain(missing);
    }

    for (const [codes, code] of [
      [{ shippingProvinceCode: '99' }, 'invalid_province'],
      [{ shippingWardCode: '26734' }, 'invalid_ward'],
      [{ shippingWardCode: '00004' }, 'invalid_ward'],
    ] as const) {
      const response = await request(server())
        .post('/api/v1/checkout/quote')
        .set(auth(customerToken))
        .send({ ...quoteBody(variantId), ...codes })
        .expect(400);
      expect(response.body).toMatchObject({ statusCode: 400, code });
    }
    expect(await prisma.checkoutQuote.count({ where: { userId: customerId } })).toBe(before);
  });

  it('BR-ORD-08, BR-ORD-12: creates a Customer COD order atomically and replays idempotently', async () => {
    const variantId = await createVariant();
    const quote = await createQuote(variantId);

    await place().send({ quoteId: quote.quoteId }).expect(400);

    const idempotencyKey = `${IDEMPOTENCY_PREFIX}${randomUUID()}`;
    const [first, retry] = await Promise.all([
      place().set('Idempotency-Key', idempotencyKey).send({ quoteId: quote.quoteId }).expect(201),
      place().set('Idempotency-Key', idempotencyKey).send({ quoteId: quote.quoteId }).expect(201),
    ]);

    expect(retry.body).toEqual(first.body);
    await place().set('Idempotency-Key', idempotencyKey).send({ quoteId: randomUUID() }).expect(409);

    const order = await prisma.order.findUniqueOrThrow({ where: { quoteId: quote.quoteId } });
    expect(order).toMatchObject({ userId: customerId, paymentMethod: 'COD', status: 'PLACED', total: BigInt(330_000) });
    expect(await prisma.inventory.findUniqueOrThrow({ where: { variantId } })).toMatchObject({ quantity: 3 });
    expect(
      await prisma.awaitingDispatchItem.findUniqueOrThrow({
        where: { orderId_variantId: { orderId: order.id, variantId } },
      }),
    ).toMatchObject({ quantity: 2 });
  });

  it('T2, BR-SHP-07: a placed COD order has exactly one PENDING COD receivable of its total; a replay adds none [TC-COD-002]', async () => {
    const variantId = await createVariant();
    const quote = await createQuote(variantId);
    const idempotencyKey = `${IDEMPOTENCY_PREFIX}${randomUUID()}`;

    const placed = await place().set('Idempotency-Key', idempotencyKey).send({ quoteId: quote.quoteId }).expect(201);
    await place().set('Idempotency-Key', idempotencyKey).send({ quoteId: quote.quoteId }).expect(201);

    const receivables = await prisma.codCollection.findMany({ where: { orderId: placed.body.id as string } });
    expect(receivables).toEqual([expect.objectContaining({ status: 'PENDING', amount: BigInt(quote.total), collectedAt: null })]);
    expect(quote.total).toBe(330_000);
  });

  it('BR-INV-04 AC07: a COD order still decrements stock at once, creates no reservation, and the quote and order bodies keep their fields [TC-RSV-006]', async () => {
    const variantId = await createVariant();
    const quote = await request(server()).post('/api/v1/checkout/quote').set(auth(customerToken)).send(quoteBody(variantId)).expect(201);
    quoteIds.push(quote.body.quoteId as string);
    expect(Object.keys(quote.body).sort()).toEqual([
      'codAllowed',
      'discount',
      'expiresAt',
      'items',
      'quoteId',
      'shippingFee',
      'shippingFeeFallback',
      'subtotal',
      'total',
    ]);
    expect(Object.keys(quote.body.items[0]).sort()).toEqual([
      'availableQuantity',
      'colorName',
      'lineTotal',
      'listPrice',
      'productName',
      'quantity',
      'sizeName',
      'sku',
      'unitPrice',
      'variantId',
    ]);
    expect(quote.body.items[0]).toMatchObject({ variantId, quantity: 2, availableQuantity: 5 });

    const placed = await place().set('Idempotency-Key', `${IDEMPOTENCY_PREFIX}${randomUUID()}`).send({ quoteId: quote.body.quoteId }).expect(201);
    expect(Object.keys(placed.body).sort()).toEqual([
      'discount',
      'id',
      'orderNumber',
      'paymentMethod',
      'placedAt',
      'shippingFee',
      'status',
      'subtotal',
      'total',
    ]);
    expect(placed.body).toMatchObject({ paymentMethod: 'COD', status: 'PLACED' });

    expect(await prisma.inventory.findUniqueOrThrow({ where: { variantId } })).toMatchObject({ quantity: 3 });
    await expect(prisma.inventoryReservation.count({ where: { orderId: placed.body.id as string } })).resolves.toBe(0);
    expect(await prisma.inventoryMovement.findMany({ where: { orderId: placed.body.id as string } })).toEqual([
      expect.objectContaining({ variantId, type: 'SALE', quantityDelta: -2, beforeQuantity: 5, afterQuantity: 3 }),
    ]);
  });

  it('ADR 0009: after a COD order the buyer reads a new empty cart and the old cart is CHECKED_OUT [TC-CHK-007]', async () => {
    const buyer = await accounts.create('CUSTOMER');
    cartOwners.push(buyer.id);
    const variantId = await createVariant();
    await request(server()).post('/api/v1/cart/me/items').set(auth(buyer.token)).send({ variantId, quantity: 2 }).expect(201);
    const before = await request(server()).get('/api/v1/cart/me').set(auth(buyer.token)).expect(200);
    const quote = await createQuote(variantId, buyer.token);

    await place(buyer.token).set('Idempotency-Key', `${IDEMPOTENCY_PREFIX}${randomUUID()}`).send({ quoteId: quote.quoteId }).expect(201);

    const after = await request(server()).get('/api/v1/cart/me').set(auth(buyer.token)).expect(200);
    expect(after.body.id).not.toBe(before.body.id);
    expect(after.body).toMatchObject({ status: 'ACTIVE', items: [], subtotal: 0 });
    expect(await prisma.cart.findUniqueOrThrow({ where: { id: before.body.id as string } })).toMatchObject({ status: 'CHECKED_OUT' });
  });

  it('ADR 0009: a COD order removes only the ordered quantity; other lines stay and the cart stays ACTIVE [TC-CHK-010]', async () => {
    const buyer = await accounts.create('CUSTOMER');
    cartOwners.push(buyer.id);
    const ordered = await createVariant();
    const kept = await createVariant();
    await request(server()).post('/api/v1/cart/me/items').set(auth(buyer.token)).send({ variantId: ordered, quantity: 3 }).expect(201);
    await request(server()).post('/api/v1/cart/me/items').set(auth(buyer.token)).send({ variantId: kept, quantity: 1 }).expect(201);
    const before = await request(server()).get('/api/v1/cart/me').set(auth(buyer.token)).expect(200);
    const quote = await createQuote(ordered, buyer.token);

    await place(buyer.token).set('Idempotency-Key', `${IDEMPOTENCY_PREFIX}${randomUUID()}`).send({ quoteId: quote.quoteId }).expect(201);

    const after = await request(server()).get('/api/v1/cart/me').set(auth(buyer.token)).expect(200);
    expect(after.body).toMatchObject({ id: before.body.id, status: 'ACTIVE' });
    const lines = (after.body.items as { variantId: string; quantity: number }[]).map(({ variantId, quantity }) => ({ variantId, quantity }));
    expect(lines).toEqual(
      expect.arrayContaining([
        { variantId: ordered, quantity: 1 },
        { variantId: kept, quantity: 1 },
      ]),
    );
    expect(lines).toHaveLength(2);
  });

  it('rejects a stale quote without creating an order or decrementing inventory', async () => {
    const variantId = await createVariant();
    const quote = await createQuote(variantId);
    await prisma.productVariant.update({ where: { id: variantId }, data: { price: 160_000n } });

    await place().set('Idempotency-Key', `${IDEMPOTENCY_PREFIX}${randomUUID()}`).send({ quoteId: quote.quoteId }).expect(409);

    expect(await prisma.order.findUnique({ where: { quoteId: quote.quoteId } })).toBeNull();
    expect(await prisma.inventory.findUniqueOrThrow({ where: { variantId } })).toMatchObject({ quantity: 5 });
  });

  it('associates an authenticated Customer quote and order with that account', async () => {
    const variantId = await createVariant();
    const quote = await createQuote(variantId, customerToken);

    const order = await place().set('Idempotency-Key', `${IDEMPOTENCY_PREFIX}${randomUUID()}`).send({ quoteId: quote.quoteId }).expect(201);

    expect(await prisma.order.findUniqueOrThrow({ where: { id: order.body.id } })).toMatchObject({
      userId: customerId,
    });
  });

  it('BR-ORD-08, BR-ORD-12: records voucher usage with the order and the buyer account, and rejects COD over the default limit [TC-CHK-005]', async () => {
    const voucher = await vouchers.create(adminId);
    const code = voucher.code;

    const discountedVariant = await createVariant();
    const discountedQuoteResponse = await request(server())
      .post('/api/v1/checkout/quote')
      .set(auth(customerToken))
      .send({ ...quoteBody(discountedVariant), voucherCode: code })
      .expect(201);
    quoteIds.push(discountedQuoteResponse.body.quoteId as string);
    expect(discountedQuoteResponse.body.discount).toBe(10_000);

    const placed = await place()
      .set('Idempotency-Key', `${IDEMPOTENCY_PREFIX}${randomUUID()}`)
      .send({ quoteId: discountedQuoteResponse.body.quoteId })
      .expect(201);
    expect(await prisma.voucherUsage.findFirst({ where: { orderId: placed.body.id } })).toMatchObject({
      voucherId: voucher.id,
      userId: customerId,
      discount: 10_000n,
    });
    expect((await prisma.voucher.findUniqueOrThrow({ where: { id: voucher.id } })).usedCount).toBe(1);

    const overLimitVariant = await createVariant(6_000_000);
    const overLimitQuote = await createQuote(overLimitVariant);
    expect(overLimitQuote.total).toBeGreaterThan(10_000_000);
    await place().set('Idempotency-Key', `${IDEMPOTENCY_PREFIX}${randomUUID()}`).send({ quoteId: overLimitQuote.quoteId }).expect(409);
    expect(await prisma.order.findUnique({ where: { quoteId: overLimitQuote.quoteId } })).toBeNull();
  });

  it('CMP-03, US-509 AC3: checkout never asks for the marketing choice: marketingConsent on quote or COD is 400 and stores no consent [TC-MKT-011]', async () => {
    const variantId = await createVariant();
    const quote = await createQuote(variantId);
    const consentsBefore = await prisma.consent.count({ where: { userId: customerId } });

    await request(server())
      .post('/api/v1/checkout/quote')
      .set(auth(customerToken))
      .send({ ...quoteBody(variantId), marketingConsent: true })
      .expect(400);
    await place().set('Idempotency-Key', `${IDEMPOTENCY_PREFIX}${randomUUID()}`).send({ quoteId: quote.quoteId, marketingConsent: true }).expect(400);

    expect(await prisma.order.findUnique({ where: { quoteId: quote.quoteId } })).toBeNull();
    expect(await prisma.consent.count({ where: { userId: customerId } })).toBe(consentsBefore);
  });

  describe('access (BR-ORD-12, ADR 0027)', () => {
    it('BR-ORD-12: quote and COD placement are 401 without a token [TC-CHK-001, TC-CHK-002] and 403 for Staff [TC-CHK-003]', async () => {
      const variantId = await createVariant();
      const staff = await accounts.create('STAFF');
      const cod = { quoteId: randomUUID() };
      const key = () => `${IDEMPOTENCY_PREFIX}${randomUUID()}`;

      await request(server()).post('/api/v1/checkout/quote').send(quoteBody(variantId)).expect(401);
      await request(server()).post('/api/v1/checkout/orders/COD').set('Idempotency-Key', key()).send(cod).expect(401);
      await request(server()).post('/api/v1/checkout/quote').set(auth(staff.token)).send(quoteBody(variantId)).expect(403);
      await place(staff.token).set('Idempotency-Key', key()).send(cod).expect(403);
    });

    it('BR-ORD-12: a deactivated Customer cannot quote or place an order (401) [TC-CHK-006]', async () => {
      const variantId = await createVariant();
      const buyer = await accounts.create('CUSTOMER');
      const quote = await createQuote(variantId, buyer.token);
      await prisma.user.update({ where: { id: buyer.id }, data: { status: 'DISABLED' } });

      await request(server()).post('/api/v1/checkout/quote').set(auth(buyer.token)).send(quoteBody(variantId)).expect(401);
      await place(buyer.token).set('Idempotency-Key', `${IDEMPOTENCY_PREFIX}${randomUUID()}`).send({ quoteId: quote.quoteId }).expect(401);
      expect(await prisma.order.findUnique({ where: { quoteId: quote.quoteId } })).toBeNull();
    });

    it('BR-ORD-12: a new quote without an owner is refused by the database', async () => {
      await expect(
        prisma.$executeRaw`INSERT INTO checkout_quotes (id, user_id, input, lines, subtotal, shipping_fee, total, fingerprint, expires_at)
          VALUES (${randomUUID()}::uuid, NULL, '{}'::jsonb, '[]'::jsonb, 1, 0, 1, ${'0'.repeat(64)}, now())`,
      ).rejects.toThrow();
    });
  });

  describe('stale quotes (sequential)', () => {
    /** Places a COD order and checks a refusal left orders, stock and awaiting dispatch as they were. */
    async function expectRefused(quoteId: string, variantId: string, status: number, token = customerToken) {
      const before = {
        orders: await prisma.order.count({ where: { quoteId } }),
        stock: (await prisma.inventory.findUniqueOrThrow({ where: { variantId } })).quantity,
        awaiting: await prisma.awaitingDispatchItem.count({ where: { variantId } }),
      };
      await place(token).set('Idempotency-Key', `${IDEMPOTENCY_PREFIX}${randomUUID()}`).send({ quoteId }).expect(status);
      expect({
        orders: await prisma.order.count({ where: { quoteId } }),
        stock: (await prisma.inventory.findUniqueOrThrow({ where: { variantId } })).quantity,
        awaiting: await prisma.awaitingDispatchItem.count({ where: { variantId } }),
      }).toEqual(before);
    }

    it('TC-SET-007: a quote uses the fallback fee an Admin set; editing it after the quote makes placing 409', async () => {
      const setFee = (value: number) =>
        request(server()).patch('/api/v1/admin/settings/shipping.fallback_fee').set(auth(adminToken)).send({ value }).expect(200);
      const variantId = await createVariant();
      await setFee(45_000);

      const quote = await createQuote(variantId);
      expect(quote.total).toBe(345_000);

      await setFee(40_000);
      await expectRefused(quote.quoteId, variantId, 409);

      const fresh = await createQuote(variantId);
      expect(fresh.total).toBe(340_000);
      await place().set('Idempotency-Key', `${IDEMPOTENCY_PREFIX}${randomUUID()}`).send({ quoteId: fresh.quoteId }).expect(201);
      expect(await prisma.order.findUniqueOrThrow({ where: { quoteId: fresh.quoteId } })).toMatchObject({ shippingFee: BigInt(40_000) });
      await prisma.setting.deleteMany();
    });

    it('stock dropping below the quoted quantity after the quote is 409', async () => {
      const variantId = await createVariant();
      const quote = await createQuote(variantId);
      await request(server())
        .post(`/api/v1/admin/inventory/${variantId}/adjust`)
        .set(auth(adminToken))
        .send({ delta: -4, reason: 'DAMAGED', note: 'Damaged after quote' })
        .expect(201);

      await expectRefused(quote.quoteId, variantId, 409);
    });

    it('a sale price starting after the quote is 409; a new quote carries the sale price into the order line', async () => {
      const variantId = await createVariant(150_000);
      const productId = (await prisma.productVariant.findUniqueOrThrow({ where: { id: variantId } })).productId;
      const stale = await createQuote(variantId);
      await request(server())
        .post(`/api/v1/admin/products/${productId}/sale-prices`)
        .set(auth(adminToken))
        .send({ variantIds: [variantId], price: 120_000, endsAt: new Date(Date.now() + 86_400_000).toISOString() })
        .expect(201);

      await expectRefused(stale.quoteId, variantId, 409);

      const fresh = await createQuote(variantId);
      const placed = await place().set('Idempotency-Key', `${IDEMPOTENCY_PREFIX}${randomUUID()}`).send({ quoteId: fresh.quoteId }).expect(201);
      expect(await prisma.orderItem.findFirstOrThrow({ where: { orderId: placed.body.id as string } })).toMatchObject({
        unitPrice: 120_000n,
      });
      await prisma.salePrice.deleteMany({ where: { variantId } });
    });

    it('a Variant archived after the quote is 409', async () => {
      const variantId = await createVariant();
      const productId = (await prisma.productVariant.findUniqueOrThrow({ where: { id: variantId } })).productId;
      await catalog.variant(productId); // BR-CAT-20.5: an ACTIVE product keeps one active Variant when this one is archived
      const quote = await createQuote(variantId);
      await request(server()).post(`/api/v1/admin/products/${productId}/variants/${variantId}/archive`).set(auth(adminToken)).expect(200);

      await expectRefused(quote.quoteId, variantId, 409);
    });

    it('an expired quote is 409', async () => {
      const variantId = await createVariant();
      const quote = await createQuote(variantId);
      await prisma.checkoutQuote.update({
        where: { id: quote.quoteId },
        data: { expiresAt: new Date(Date.now() - 60_000) },
      });

      await expectRefused(quote.quoteId, variantId, 409);
    });

    it("Customer B placing Customer A's quote is 403; an unknown quote is 404", async () => {
      const variantId = await createVariant();
      const quoteOfA = await createQuote(variantId, customerToken);
      const customerB = await accounts.create('CUSTOMER');

      await expectRefused(quoteOfA.quoteId, variantId, 403, customerB.token);
      await place().set('Idempotency-Key', `${IDEMPOTENCY_PREFIX}${randomUUID()}`).send({ quoteId: randomUUID() }).expect(404);
    });
  });
});
