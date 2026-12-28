import { randomUUID } from 'node:crypto';
import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { PrismaService } from '#src/infrastructure/database/prisma.service.js';
import { FakeGhnClient, type FakeGhnFeeAnswer } from '#src/modules/fulfillment/testing/fake-ghn-client.js';
import { CatalogFixtures } from '../../support/catalog-fixtures.js';
import { CodOrderFixtures } from '../../support/cod-order-fixtures.js';
import { createTestApp } from '../../support/create-test-app.js';
import { TestAccounts } from '../../support/test-accounts.js';

const TEST_EMAIL_DOMAIN = '@checkout-shipping-fee.e2e-test.local';
const TEST_CODE_PREFIX = 'E2SF';
const PHONE_PREFIX = '0999131';
const WARD = '26740';
const MAPPING = { ghnProvinceId: 1_000_001, ghnProvinceName: 'Hồ Chí Minh', ghnWardId: 1_003_646, ghnWardName: 'P. Sài Gòn' };
const PRICE = 100_000;
/** Sản phẩm của `CatalogFixtures`. */
const WEIGHT_GRAMS = 250;
const GHN_FEE = 41_500;
/** Cấu hình vận hành mặc định (US-1002). */
const FALLBACK_FEE = 30_000;
const FREE_SHIPPING_THRESHOLD = 500_000;

type Quote = { quoteId: string; subtotal: number; shippingFee: number; total: number };

/** Phí ship của Tính thử và đơn COD (US-1003, Ticket 130) với GHN giả. */
describe('Checkout — GHN shipping fee (e2e)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let ghn: FakeGhnClient;
  let accounts: TestAccounts;
  let catalog: CatalogFixtures;
  let orders: CodOrderFixtures;
  let token: string;
  let variantId: string;
  const quoteIds: string[] = [];

  beforeAll(async () => {
    ghn = new FakeGhnClient();
    const created = await createTestApp({ ghn });
    app = created.app;
    prisma = created.moduleFixture.get(PrismaService);
    accounts = new TestAccounts(app, created.moduleFixture, TEST_EMAIL_DOMAIN);
    token = (await accounts.create('CUSTOMER')).token;
    catalog = new CatalogFixtures(app, prisma, (await accounts.create('ADMIN')).token, TEST_CODE_PREFIX);
    orders = new CodOrderFixtures(app, prisma, PHONE_PREFIX);
    variantId = await catalog.variant(await catalog.activeProduct(await catalog.category()), { price: PRICE, stock: 100 });
  });

  beforeEach(async () => {
    ghn.feeRequests.length = 0;
    ghn.feeAnswers.length = 0;
    ghn.fee = GHN_FEE;
    await prisma.ghnWardMapping.upsert({ where: { wardCode: WARD }, create: { wardCode: WARD, ...MAPPING }, update: MAPPING });
  });

  afterAll(async () => {
    await prisma.ghnWardMapping.deleteMany({ where: { wardCode: WARD } });
    await orders.cleanup();
    await prisma.checkoutQuote.deleteMany({ where: { id: { in: quoteIds } } });
    await catalog.cleanup();
    await accounts.cleanup();
    await app.close();
  });

  const post = (path: string) =>
    request(app.getHttpServer())
      .post(`/api/v1/checkout/${path}`)
      .set({ Authorization: `Bearer ${token}` });
  const newKey = () => `${PHONE_PREFIX}-${randomUUID()}`;
  const place = (quoteId: string, key = newKey()) => post('orders/COD').set('Idempotency-Key', key).send({ quoteId });
  const flagsOf = (orderId: string) => prisma.orderFlag.findMany({ where: { orderId }, select: { type: true, details: true } });

  async function quote(quantity = 2): Promise<Quote> {
    const { body } = await post('quote')
      .send({
        items: [{ variantId, quantity }],
        contactName: 'Shipping Fee Test',
        contactPhone: orders.phone(),
        shippingProvinceCode: '79',
        shippingWardCode: WARD,
        shippingAddress: '123 Nguyen Hue',
      })
      .expect(201);
    quoteIds.push(body.quoteId as string);
    return body as Quote;
  }

  /** Đặt đơn bị 409: không có đơn và tồn không đổi. */
  async function expectRefused(quoteId: string) {
    const stock = () => prisma.inventory.findUniqueOrThrow({ where: { variantId }, select: { quantity: true } });
    const before = await stock();
    const { body } = await place(quoteId).expect(409);
    expect(body).toMatchObject({ statusCode: 409, message: 'Price, stock, voucher, or shipping changed; request a new quote' });
    expect(await prisma.order.findUnique({ where: { quoteId } })).toBeNull();
    expect(await stock()).toEqual(before);
  }

  it('BR-SHP-01: the quote and the order charge the GHN fee for the ward ID and weight times quantity, without a flag [TC-SHP-041]', async () => {
    const quoted = await quote(3);

    expect(quoted).toMatchObject({ subtotal: 3 * PRICE, shippingFee: GHN_FEE, total: 3 * PRICE + GHN_FEE });
    expect(ghn.feeRequests).toEqual([
      {
        ghnWardId: MAPPING.ghnWardId,
        address: '123 Nguyen Hue, P. Sài Gòn, Hồ Chí Minh',
        weightGrams: 3 * WEIGHT_GRAMS,
        serviceTypeId: 2,
      },
    ]);

    const { body } = await place(quoted.quoteId).expect(201);
    const order = await prisma.order.findUniqueOrThrow({ where: { id: body.id as string } });
    expect(order).toMatchObject({ shippingFee: BigInt(GHN_FEE), total: BigInt(quoted.total) });
    expect(await flagsOf(order.id)).toEqual([]);
  });

  it.each<[string, FakeGhnFeeAnswer | null]>([
    ['GHN is down', { kind: 'unavailable', message: 'GHN returned HTTP 500' }],
    ['GHN refuses the route', { kind: 'rejected', message: 'route not found service' }],
    ['the ward is not mapped', null],
  ])('BR-SHP-02: %s: the fallback fee is charged and the order gets exactly one flag, also after a replay [TC-SHP-042]', async (_label, answer) => {
    if (answer) ghn.feeAnswers.push(answer, answer);
    else await prisma.ghnWardMapping.deleteMany({ where: { wardCode: WARD } });

    const quoted = await quote();
    expect(quoted).toMatchObject({ shippingFee: FALLBACK_FEE, total: 2 * PRICE + FALLBACK_FEE });

    const key = newKey();
    const first = await place(quoted.quoteId, key).expect(201);
    const replay = await place(quoted.quoteId, key).expect(201);

    expect(replay.body).toEqual(first.body);
    expect(await flagsOf(first.body.id as string)).toEqual([{ type: 'SHIPPING_FEE_FALLBACK', details: { shippingFee: FALLBACK_FEE } }]);
    expect(ghn.feeRequests).toHaveLength(answer ? 2 : 0);
  });

  it('BR-SHP-03: an order at the free-shipping threshold ships free, without asking GHN and without a flag [TC-SHP-043]', async () => {
    const quoted = await quote(FREE_SHIPPING_THRESHOLD / PRICE);
    expect(quoted).toMatchObject({ subtotal: FREE_SHIPPING_THRESHOLD, shippingFee: 0, total: FREE_SHIPPING_THRESHOLD });

    const { body } = await place(quoted.quoteId).expect(201);

    expect(await flagsOf(body.id as string)).toEqual([]);
    expect(ghn.feeRequests).toEqual([]);
  });

  it('BR-ORD-07: a GHN fee that changed after the quote is 409 and creates nothing; a new quote places [TC-SHP-044]', async () => {
    const outdated = await quote();
    ghn.fee = GHN_FEE + 1_000;

    await expectRefused(outdated.quoteId);

    const renewed = await quote();
    expect(renewed.shippingFee).toBe(GHN_FEE + 1_000);
    await place(renewed.quoteId).expect(201);
  });

  it('BR-ORD-07: GHN failing at placement after a GHN-priced quote is 409, not a silent fallback [TC-SHP-045]', async () => {
    const quoted = await quote();
    ghn.feeAnswers.push({ kind: 'unavailable', message: 'GHN returned HTTP 500' });

    await expectRefused(quoted.quoteId);
  });
});
