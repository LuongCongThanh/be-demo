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
    await prisma.order.deleteMany({ where: { id: { in: orderIds } } });
    await prisma.idempotencyKey.deleteMany({
      where: { scope: 'checkout.place-order', key: { startsWith: IDEMPOTENCY_PREFIX } },
    });
    await prisma.checkoutQuote.deleteMany({ where: { id: { in: quoteIds } } });
    await catalog.cleanup();
    await accounts.cleanup();
    await app.close();
  });

  const server = () => app.getHttpServer();
  const auth = (token: string) => ({ Authorization: `Bearer ${token}` });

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
      shippingWardCode: '26734',
      shippingAddress: '123 Nguyen Hue',
    };
  }

  async function createQuote(variantId: string, token?: string) {
    const req = request(server()).post('/api/v1/checkout/quote');
    if (token) req.set(auth(token));
    const response = await req.send(quoteBody(variantId)).expect(201);
    quoteIds.push(response.body.quoteId as string);
    return response.body as { quoteId: string; total: number; expiresAt: string };
  }

  it('creates a guest COD order atomically and replays idempotently', async () => {
    const variantId = await createVariant();
    const quote = await createQuote(variantId);

    await request(server()).post('/api/v1/checkout/orders/COD').send({ quoteId: quote.quoteId }).expect(400);

    const idempotencyKey = `${IDEMPOTENCY_PREFIX}${randomUUID()}`;
    const [first, retry] = await Promise.all([
      request(server()).post('/api/v1/checkout/orders/COD').set('Idempotency-Key', idempotencyKey).send({ quoteId: quote.quoteId }).expect(201),
      request(server()).post('/api/v1/checkout/orders/COD').set('Idempotency-Key', idempotencyKey).send({ quoteId: quote.quoteId }).expect(201),
    ]);

    expect(retry.body).toEqual(first.body);
    await request(server()).post('/api/v1/checkout/orders/COD').set('Idempotency-Key', idempotencyKey).send({ quoteId: randomUUID() }).expect(409);

    const order = await prisma.order.findUniqueOrThrow({ where: { quoteId: quote.quoteId } });
    expect(order).toMatchObject({ userId: null, paymentMethod: 'COD', status: 'PLACED', total: BigInt(330_000) });
    expect(await prisma.inventory.findUniqueOrThrow({ where: { variantId } })).toMatchObject({ quantity: 3 });
    expect(
      await prisma.awaitingDispatchItem.findUniqueOrThrow({
        where: { orderId_variantId: { orderId: order.id, variantId } },
      }),
    ).toMatchObject({ quantity: 2 });
  });

  it('rejects a stale quote without creating an order or decrementing inventory', async () => {
    const variantId = await createVariant();
    const quote = await createQuote(variantId);
    await prisma.productVariant.update({ where: { id: variantId }, data: { price: 160_000n } });

    await request(server())
      .post('/api/v1/checkout/orders/COD')
      .set('Idempotency-Key', `${IDEMPOTENCY_PREFIX}${randomUUID()}`)
      .send({ quoteId: quote.quoteId })
      .expect(409);

    expect(await prisma.order.findUnique({ where: { quoteId: quote.quoteId } })).toBeNull();
    expect(await prisma.inventory.findUniqueOrThrow({ where: { variantId } })).toMatchObject({ quantity: 5 });
  });

  it('associates an authenticated Customer quote and order with that account', async () => {
    const variantId = await createVariant();
    const quote = await createQuote(variantId, customerToken);

    const order = await request(server())
      .post('/api/v1/checkout/orders/COD')
      .set(auth(customerToken))
      .set('Idempotency-Key', `${IDEMPOTENCY_PREFIX}${randomUUID()}`)
      .send({ quoteId: quote.quoteId })
      .expect(201);

    expect(await prisma.order.findUniqueOrThrow({ where: { id: order.body.id } })).toMatchObject({
      userId: customerId,
    });
  });

  it('records voucher usage with the order and rejects COD over the default limit', async () => {
    const voucher = await vouchers.create(adminId);
    const code = voucher.code;

    const discountedVariant = await createVariant();
    const discountedQuoteResponse = await request(server())
      .post('/api/v1/checkout/quote')
      .send({ ...quoteBody(discountedVariant), voucherCode: code })
      .expect(201);
    quoteIds.push(discountedQuoteResponse.body.quoteId as string);
    expect(discountedQuoteResponse.body.discount).toBe(10_000);

    const placed = await request(server())
      .post('/api/v1/checkout/orders/COD')
      .set('Idempotency-Key', `${IDEMPOTENCY_PREFIX}${randomUUID()}`)
      .send({ quoteId: discountedQuoteResponse.body.quoteId })
      .expect(201);
    expect(await prisma.voucherUsage.findFirst({ where: { orderId: placed.body.id } })).toMatchObject({
      voucherId: voucher.id,
      discount: 10_000n,
    });
    expect((await prisma.voucher.findUniqueOrThrow({ where: { id: voucher.id } })).usedCount).toBe(1);

    const overLimitVariant = await createVariant(6_000_000);
    const overLimitQuote = await createQuote(overLimitVariant);
    expect(overLimitQuote.total).toBeGreaterThan(10_000_000);
    await request(server())
      .post('/api/v1/checkout/orders/COD')
      .set('Idempotency-Key', `${IDEMPOTENCY_PREFIX}${randomUUID()}`)
      .send({ quoteId: overLimitQuote.quoteId })
      .expect(409);
    expect(await prisma.order.findUnique({ where: { quoteId: overLimitQuote.quoteId } })).toBeNull();
  });

  describe('stale quotes (sequential)', () => {
    /** Places a COD order and checks a refusal left orders, stock and awaiting dispatch as they were. */
    async function expectRefused(quoteId: string, variantId: string, status: number, token?: string) {
      const before = {
        orders: await prisma.order.count({ where: { quoteId } }),
        stock: (await prisma.inventory.findUniqueOrThrow({ where: { variantId } })).quantity,
        awaiting: await prisma.awaitingDispatchItem.count({ where: { variantId } }),
      };
      const req = request(server()).post('/api/v1/checkout/orders/COD');
      if (token) req.set(auth(token));
      await req.set('Idempotency-Key', `${IDEMPOTENCY_PREFIX}${randomUUID()}`).send({ quoteId }).expect(status);
      expect({
        orders: await prisma.order.count({ where: { quoteId } }),
        stock: (await prisma.inventory.findUniqueOrThrow({ where: { variantId } })).quantity,
        awaiting: await prisma.awaitingDispatchItem.count({ where: { variantId } }),
      }).toEqual(before);
    }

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
      const placed = await request(server())
        .post('/api/v1/checkout/orders/COD')
        .set('Idempotency-Key', `${IDEMPOTENCY_PREFIX}${randomUUID()}`)
        .send({ quoteId: fresh.quoteId })
        .expect(201);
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
      await request(server())
        .post('/api/v1/checkout/orders/COD')
        .set('Idempotency-Key', `${IDEMPOTENCY_PREFIX}${randomUUID()}`)
        .send({ quoteId: randomUUID() })
        .expect(404);
    });
  });
});
