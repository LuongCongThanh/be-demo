import { randomUUID } from 'node:crypto';
import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { PrismaService } from '#src/infrastructure/database/prisma.service.js';
import { CatalogFixtures } from '../support/catalog-fixtures.js';
import { createTestApp } from '../support/create-test-app.js';
import { TestAccounts, type TestAccount } from '../support/test-accounts.js';
import { VoucherFixtures } from '../support/voucher-fixtures.js';

const EMAIL_DOMAIN = '@checkout-race.e2e-test.local';
const CODE_PREFIX = 'E2CR';
const PHONE_PREFIX = '0999222';
const IDEMPOTENCY_PREFIX = 'checkout-race-e2e-';

describe('Checkout — concurrent COD placement (e2e)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let accounts: TestAccounts;
  let catalog: CatalogFixtures;
  let vouchers: VoucherFixtures;
  let admin: TestAccount;
  const quoteIds: string[] = [];
  /** Token of the Customer who made each quote: only that account may place it (BR-ORD-12). */
  const owners = new Map<string, string>();
  /** Customers whose carts a test creates: cart_items block deleting the Variants. */
  const cartOwners: string[] = [];

  beforeAll(async () => {
    const created = await createTestApp();
    app = created.app;
    prisma = created.moduleFixture.get(PrismaService);
    accounts = new TestAccounts(app, created.moduleFixture, EMAIL_DOMAIN);
    admin = await accounts.create('ADMIN');
    catalog = new CatalogFixtures(app, prisma, admin.token, CODE_PREFIX);
    vouchers = new VoucherFixtures(prisma, CODE_PREFIX);
  });

  afterAll(async () => {
    const orderIds = (await prisma.order.findMany({ where: { contactPhone: { startsWith: PHONE_PREFIX } }, select: { id: true } })).map(
      ({ id }) => id,
    );
    await prisma.inventoryMovement.deleteMany({ where: { orderId: { in: orderIds } } });
    await prisma.awaitingDispatchItem.deleteMany({ where: { orderId: { in: orderIds } } });
    await prisma.voucherUsage.deleteMany({ where: { orderId: { in: orderIds } } });
    await vouchers.cleanup();
    await prisma.orderItem.deleteMany({ where: { orderId: { in: orderIds } } });
    await prisma.codCollection.deleteMany({ where: { orderId: { in: orderIds } } });
    await prisma.orderFlag.deleteMany({ where: { orderId: { in: orderIds } } });
    await prisma.order.deleteMany({ where: { id: { in: orderIds } } });
    await prisma.idempotencyKey.deleteMany({ where: { key: { startsWith: IDEMPOTENCY_PREFIX } } });
    await prisma.checkoutQuote.deleteMany({ where: { id: { in: quoteIds } } });
    await prisma.cart.deleteMany({ where: { userId: { in: cartOwners } } });
    await catalog.cleanup();
    await accounts.cleanup();
    await app.close();
  });

  const server = () => app.getHttpServer();
  const phone = () => `${PHONE_PREFIX}${String(Math.floor(Math.random() * 9000) + 1000)}`;
  const key = () => `${IDEMPOTENCY_PREFIX}${randomUUID()}`;

  async function variant(stock: number) {
    const productId = await catalog.activeProduct();
    return catalog.variant(productId, { stock, price: 150_000 });
  }

  /** A quote by a new Customer, so each quote is another buyer. */
  async function quote(variantId: string, options: { phone?: string; voucherCode?: string; quantity?: number } = {}): Promise<string> {
    const { token } = await accounts.create('CUSTOMER');
    const res = await request(server())
      .post('/api/v1/checkout/quote')
      .set('Authorization', `Bearer ${token}`)
      .send({
        items: [{ variantId, quantity: options.quantity ?? 1 }],
        contactName: 'Race Test',
        contactPhone: options.phone ?? phone(),
        shippingProvinceCode: '79',
        shippingWardCode: '26740',
        shippingAddress: '1 Le Loi',
        ...(options.voucherCode ? { voucherCode: options.voucherCode } : {}),
      })
      .expect(201);
    quoteIds.push(res.body.quoteId as string);
    owners.set(res.body.quoteId as string, token);
    return res.body.quoteId as string;
  }

  const place = (quoteId: string, idempotencyKey = key()) =>
    request(server())
      .post('/api/v1/checkout/orders/COD')
      .set('Authorization', `Bearer ${owners.get(quoteId)}`)
      .set('Idempotency-Key', idempotencyKey)
      .send({ quoteId });

  const stock = async (variantId: string) => (await prisma.inventory.findUniqueOrThrow({ where: { variantId } })).quantity;
  const ordersOf = (variantId: string) => prisma.orderItem.count({ where: { variantId } });
  const awaiting = (variantId: string) => prisma.awaitingDispatchItem.count({ where: { variantId } });
  const statuses = (responses: { status: number }[]) => responses.map((res) => res.status).sort();

  it('BR-INV-02: last unit, two quotes for the last unit placed together: one 201, one 409; stock 0, one order, one awaiting line', async () => {
    const variantId = await variant(1);
    const [a, b] = [await quote(variantId), await quote(variantId)];

    const results = await Promise.all([place(a), place(b)]);

    expect(statuses(results)).toEqual([201, 409]);
    expect(await stock(variantId)).toBe(0);
    expect(await ordersOf(variantId)).toBe(1);
    expect(await awaiting(variantId)).toBe(1);
  });

  it('BR-INV-02: many buyers, stock 2, five quotes placed together: exactly two orders; stock 0, never negative', async () => {
    const variantId = await variant(2);
    const quotes: string[] = [];
    for (let i = 0; i < 5; i++) quotes.push(await quote(variantId));

    const results = await Promise.all(quotes.map((q) => place(q)));

    expect(results.filter((res) => res.status === 201)).toHaveLength(2);
    expect(results.filter((res) => res.status === 409)).toHaveLength(3);
    expect(await stock(variantId)).toBe(0);
    expect(await ordersOf(variantId)).toBe(2);
  });

  it('one quote with two different Idempotency-Keys placed together: one order, the other 409, stock taken once', async () => {
    const variantId = await variant(5);
    const q = await quote(variantId, { quantity: 2 });

    const results = await Promise.all([place(q), place(q)]);

    expect(statuses(results)).toEqual([201, 409]);
    expect(await prisma.order.count({ where: { quoteId: q } })).toBe(1);
    expect(await stock(variantId)).toBe(3);
  });

  it('one Idempotency-Key, five requests together: one order, stock taken once; every 201 has the same body; 409 only "still processing"', async () => {
    const variantId = await variant(5);
    const q = await quote(variantId);
    const shared = key();

    const results = await Promise.all(Array.from({ length: 5 }, () => place(q, shared)));

    const created = results.filter((res) => res.status === 201);
    expect(created.length).toBeGreaterThanOrEqual(1);
    for (const res of created) expect(res.body).toEqual(created[0]?.body);
    for (const res of results.filter((r) => r.status !== 201)) {
      expect(res.status).toBe(409);
      expect(res.body.message).toContain('still processing');
    }
    expect(await prisma.order.count({ where: { quoteId: q } })).toBe(1);
    expect(await stock(variantId)).toBe(4);
  });

  it('BR-VCH-04 last Voucher use: totalLimit 1, two buyers with different phones placed together: one 201, one 409; used once', async () => {
    // Mỗi người mua một Biến thể: đơn của người này không làm lệch quote của người kia, nên 409 chỉ có thể do giới hạn Voucher.
    const [first, second] = [await variant(10), await variant(10)];
    const voucher = await vouchers.create(admin.id, { totalLimit: 1 });
    const [a, b] = [await quote(first, { voucherCode: voucher.code }), await quote(second, { voucherCode: voucher.code })];

    const results = await Promise.all([place(a), place(b)]);

    expect(statuses(results)).toEqual([201, 409]);
    expect((await prisma.voucher.findUniqueOrThrow({ where: { id: voucher.id } })).usedCount).toBe(1);
    expect(await prisma.voucherUsage.count({ where: { voucherId: voucher.id } })).toBe(1);
  });

  it('BR-VCH-07: perBuyerLimit 1, two quotes with the same phone placed together: one order', async () => {
    const [first, second] = [await variant(10), await variant(10)];
    const voucher = await vouchers.create(admin.id, { perBuyerLimit: 1 });
    const samePhone = phone();
    const [a, b] = [
      await quote(first, { voucherCode: voucher.code, phone: samePhone }),
      await quote(second, { voucherCode: voucher.code, phone: samePhone }),
    ];

    const results = await Promise.all([place(a), place(b)]);

    expect(statuses(results)).toEqual([201, 409]);
    expect(await prisma.voucherUsage.count({ where: { voucherId: voucher.id } })).toBe(1);
  });

  it('ADR 0009: adding to the cart while placing an order: the order lines equal the quote lines and only the quoted line leaves the cart [TC-CHK-009]', async () => {
    const quoted = await variant(10);
    const added = await variant(10);
    for (let round = 0; round < 3; round++) {
      const buyer = await accounts.create('CUSTOMER');
      cartOwners.push(buyer.id);
      const cart = (path: string) => request(server()).post(`/api/v1/cart/me${path}`).set('Authorization', `Bearer ${buyer.token}`);
      await cart('/items').send({ variantId: quoted, quantity: 1 }).expect(201);
      const quoteRes = await request(server())
        .post('/api/v1/checkout/quote')
        .set('Authorization', `Bearer ${buyer.token}`)
        .send({
          items: [{ variantId: quoted, quantity: 1 }],
          contactName: 'Race Test',
          contactPhone: phone(),
          shippingProvinceCode: '79',
          shippingWardCode: '26740',
          shippingAddress: '1 Le Loi',
        })
        .expect(201);
      const quoteId = quoteRes.body.quoteId as string;
      quoteIds.push(quoteId);
      owners.set(quoteId, buyer.token);

      const [edit, placed] = await Promise.all([cart('/items').send({ variantId: added, quantity: 2 }), place(quoteId)]);

      expect(placed.status).toBe(201);
      expect([201, 404]).toContain(edit.status);
      const order = await prisma.order.findUniqueOrThrow({ where: { quoteId }, include: { items: true } });
      expect(order.items.map(({ variantId, quantity }) => ({ variantId, quantity }))).toEqual([{ variantId: quoted, quantity: 1 }]);
      const carts = await prisma.cart.findMany({ where: { userId: buyer.id }, include: { items: true }, orderBy: { createdAt: 'asc' } });
      const active = carts.filter(({ status }) => status === 'ACTIVE');
      expect(active.length).toBeLessThanOrEqual(1);
      const activeLines = active.flatMap(({ items }) => items.map(({ variantId, quantity }) => ({ variantId, quantity })));
      expect(activeLines).toEqual(edit.status === 201 ? [{ variantId: added, quantity: 2 }] : []);
      if (edit.status !== 201) expect(carts[0].status).toBe('CHECKED_OUT');
    }
  });
});
