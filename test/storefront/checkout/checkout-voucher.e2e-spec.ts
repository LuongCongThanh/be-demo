import { randomUUID } from 'node:crypto';
import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { Prisma } from '#src/generated/prisma/client.js';
import { FakeClock } from '#src/infrastructure/clock/testing/fake-clock.js';
import { PrismaService } from '#src/infrastructure/database/prisma.service.js';
import { CatalogFixtures } from '../../support/catalog-fixtures.js';
import { createTestApp } from '../../support/create-test-app.js';
import { TestAccounts } from '../../support/test-accounts.js';
import { VoucherFixtures } from '../../support/voucher-fixtures.js';

const TEST_EMAIL_DOMAIN = '@checkout-voucher.e2e-test.local';
const TEST_CODE_PREFIX = 'E2CV';
const PHONE = '09991002345';
const IDEMPOTENCY_PREFIX = 'checkout-voucher-e2e-';
/** Giá Biến thể 100.000 × 2 = Tạm tính 200.000. */
const SUBTOTAL = 200_000;
const MINUTE = 60_000;

/** Bảng quyết định BR-VCH-04 qua `POST /checkout/quote`; mốc thời gian theo `FakeClock` của app. */
describe('Checkout — voucher conditions at quote (e2e)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let accounts: TestAccounts;
  let catalog: CatalogFixtures;
  let vouchers: VoucherFixtures;
  let adminId: string;
  let customerToken: string;
  let variantId: string;
  const quoteIds: string[] = [];
  const clock = new FakeClock();

  beforeAll(async () => {
    const created = await createTestApp({ clock });
    app = created.app;
    prisma = created.moduleFixture.get(PrismaService);
    accounts = new TestAccounts(app, created.moduleFixture, TEST_EMAIL_DOMAIN);

    const admin = await accounts.create('ADMIN');
    adminId = admin.id;
    customerToken = (await accounts.create('CUSTOMER')).token;

    catalog = new CatalogFixtures(app, prisma, admin.token, TEST_CODE_PREFIX);
    vouchers = new VoucherFixtures(prisma, TEST_CODE_PREFIX);
    const [categoryId, colorId, sizeId] = [await catalog.category(), await catalog.color(), await catalog.size()];
    variantId = await catalog.variant(await catalog.activeProduct(categoryId), { price: SUBTOTAL / 2, sizeId, colorId, stock: 20 });
  });

  afterAll(async () => {
    const orders = await prisma.order.findMany({ where: { contactPhone: PHONE }, select: { id: true } });
    const orderIds = orders.map(({ id }) => id);
    await prisma.inventoryMovement.deleteMany({ where: { orderId: { in: orderIds } } });
    await prisma.awaitingDispatchItem.deleteMany({ where: { orderId: { in: orderIds } } });
    await prisma.voucherUsage.deleteMany({ where: { orderId: { in: orderIds } } });
    await vouchers.cleanup();
    await prisma.orderItem.deleteMany({ where: { orderId: { in: orderIds } } });
    await prisma.codCollection.deleteMany({ where: { orderId: { in: orderIds } } });
    await prisma.orderFlag.deleteMany({ where: { orderId: { in: orderIds } } });
    await prisma.order.deleteMany({ where: { id: { in: orderIds } } });
    await prisma.idempotencyKey.deleteMany({ where: { scope: 'checkout.place-order', key: { startsWith: IDEMPOTENCY_PREFIX } } });
    await prisma.checkoutQuote.deleteMany({ where: { id: { in: quoteIds } } });
    await catalog.cleanup();
    await accounts.cleanup();
    await app.close();
  });

  beforeEach(() => {
    clock.set(new Date());
  });

  const auth = () => ({ Authorization: `Bearer ${customerToken}` });
  const unavailable = (code: string) => `Voucher "${code}" is unavailable or does not meet its conditions`;

  async function quote(voucherCode: string) {
    const res = await request(app.getHttpServer())
      .post('/api/v1/checkout/quote')
      .set(auth())
      .send({
        items: [{ variantId, quantity: 2 }],
        contactName: 'Voucher Test',
        contactPhone: PHONE,
        shippingProvinceCode: '79',
        shippingWardCode: '26740',
        shippingAddress: '123 Nguyen Hue',
        voucherCode,
      });
    if (res.status === 201) quoteIds.push(res.body.quoteId as string);
    return res;
  }

  async function expectApplies(code: string) {
    const res = await quote(code);
    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({ subtotal: SUBTOTAL, discount: 10_000 });
    return res.body as { quoteId: string };
  }

  async function expectRefused(code: string, message = unavailable(code)) {
    const res = await quote(code);
    expect(res.status).toBe(400);
    expect(res.body).toMatchObject({ statusCode: 400, message });
  }

  function voucher(overrides: Partial<Prisma.VoucherUncheckedCreateInput> = {}) {
    const now = clock.now().getTime();
    return vouchers.create(adminId, { startsAt: new Date(now - MINUTE), endsAt: new Date(now + 60 * MINUTE), ...overrides });
  }

  it.each([
    ['equal to the minimum applies', SUBTOTAL, true],
    ['1 VND below the minimum is refused', SUBTOTAL + 1, false],
    ['above the minimum applies', SUBTOTAL - 1, true],
  ])('BR-VCH-04: a subtotal %s [TC-CLOCK-015]', async (_label, minSubtotal, applies) => {
    const { code } = await voucher({ minSubtotal: BigInt(minSubtotal) });

    if (applies) await expectApplies(code);
    else await expectRefused(code);
  });

  it('BR-VCH-04: a voucher is refused 1 ms before it starts and applies from its start, by the clock [TC-CLOCK-015]', async () => {
    const startsAt = new Date(clock.now().getTime() + MINUTE);
    const { code } = await voucher({ startsAt });

    clock.set(new Date(startsAt.getTime() - 1));
    await expectRefused(code);
    clock.set(startsAt);
    await expectApplies(code);
  });

  it('BR-VCH-04: a voucher applies 1 ms before it ends and is refused from its end, by the clock [TC-CLOCK-015]', async () => {
    const endsAt = new Date(clock.now().getTime() + MINUTE);
    const { code } = await voucher({ endsAt });

    clock.set(new Date(endsAt.getTime() - 1));
    await expectApplies(code);
    clock.set(endsAt);
    await expectRefused(code);
  });

  it('BR-VCH-04: a switched-off voucher is refused inside its period [TC-CLOCK-015]', async () => {
    const { code } = await voucher({ isActive: false });

    await expectRefused(code);
  });

  it('BR-VCH-04: one total use left applies; none left is refused [TC-CLOCK-015]', async () => {
    const oneLeft = await voucher({ totalLimit: 3, usedCount: 2 });
    const noneLeft = await voucher({ totalLimit: 3, usedCount: 3 });

    await expectApplies(oneLeft.code);
    await expectRefused(noneLeft.code);
  });

  it('BR-VCH-04: a buyer who used up the per-buyer limit is refused; the order that used it went through [TC-CLOCK-015]', async () => {
    const { code } = await voucher({ perBuyerLimit: 1 });
    const { quoteId } = await expectApplies(code);
    await request(app.getHttpServer())
      .post('/api/v1/checkout/orders/COD')
      .set(auth())
      .set('Idempotency-Key', `${IDEMPOTENCY_PREFIX}${randomUUID()}`)
      .send({ quoteId })
      .expect(201);

    await expectRefused(code, `Voucher "${code}" has reached this buyer's usage limit`);
  });
});
