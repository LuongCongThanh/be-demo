import { randomUUID } from 'node:crypto';
import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { PrismaService } from '#src/infrastructure/database/prisma.service.js';
import { CatalogFixtures } from '../../support/catalog-fixtures.js';
import { createTestApp } from '../../support/create-test-app.js';
import { ReservationFixtures } from '../../support/reservation-fixtures.js';
import { TestAccounts, type TestAccount } from '../../support/test-accounts.js';

const EMAIL_DOMAIN = '@inventory-list.e2e-test.local';
const CODE_PREFIX = 'E2IL';
const PHONE_PREFIX = '0999112';
const IDEMPOTENCY_PREFIX = 'inventory-list-e2e-';

type StockRow = {
  variantId: string;
  sku: string;
  productName: string;
  stockQuantity: number;
  reservedQuantity: number;
  awaitingDispatchQuantity: number;
  availableQuantity: number;
};

type MovementRow = { id: string; createdAt: string; variantId: string; sku: string | null; type: string; actorName: string | null };

describe('Inventory — stock list and movement ledger over HTTP (e2e)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let accounts: TestAccounts;
  let catalog: CatalogFixtures;
  let reservations: ReservationFixtures;
  let admin: TestAccount;
  let staff: TestAccount;
  let customer: TestAccount;
  const quoteIds: string[] = [];

  beforeAll(async () => {
    const created = await createTestApp();
    app = created.app;
    prisma = created.moduleFixture.get(PrismaService);
    accounts = new TestAccounts(app, created.moduleFixture, EMAIL_DOMAIN);
    admin = await accounts.create('ADMIN');
    staff = await accounts.create('STAFF');
    customer = await accounts.create('CUSTOMER');
    catalog = new CatalogFixtures(app, prisma, admin.token, CODE_PREFIX);
    // Đơn online tối thiểu của Giữ hàng (FK), SĐT riêng nên không trùng đơn COD của spec.
    reservations = new ReservationFixtures(prisma, '0999884');
  });

  afterAll(async () => {
    await reservations.cleanup();
    const orderIds = (await prisma.order.findMany({ where: { contactPhone: { startsWith: PHONE_PREFIX } }, select: { id: true } })).map(
      ({ id }) => id,
    );
    await prisma.inventoryMovement.deleteMany({ where: { orderId: { in: orderIds } } });
    await prisma.awaitingDispatchItem.deleteMany({ where: { orderId: { in: orderIds } } });
    await prisma.orderItem.deleteMany({ where: { orderId: { in: orderIds } } });
    await prisma.codCollection.deleteMany({ where: { orderId: { in: orderIds } } });
    await prisma.orderFlag.deleteMany({ where: { orderId: { in: orderIds } } });
    await prisma.order.deleteMany({ where: { id: { in: orderIds } } });
    await prisma.idempotencyKey.deleteMany({ where: { key: { startsWith: IDEMPOTENCY_PREFIX } } });
    await prisma.checkoutQuote.deleteMany({ where: { id: { in: quoteIds } } });
    await catalog.cleanup();
    await accounts.cleanup();
    await app.close();
  });

  const server = () => app.getHttpServer();
  const as = (account: TestAccount) => ({ Authorization: `Bearer ${account.token}` });
  const list = (query: Record<string, string | number>, account = admin) =>
    request(server()).get('/api/v1/admin/inventory').query(query).set(as(account));
  const ledger = (query: Record<string, string | number>, account = admin) =>
    request(server()).get('/api/v1/admin/inventory/movements').query(query).set(as(account));

  /** Một Sản phẩm Đang bán tên `name` và các Biến thể có tồn `stocks`; trả id Biến thể theo thứ tự. */
  async function product(name: string, stocks: number[]) {
    const productId = await catalog.activeProduct();
    await prisma.product.update({ where: { id: productId }, data: { name } });
    const variantIds: string[] = [];
    for (const stock of stocks) variantIds.push(await catalog.variant(productId, { stock }));
    return variantIds;
  }

  /** Token riêng mỗi test, để `q` chỉ trúng Biến thể của test đó. */
  const token = () => randomUUID().slice(0, 8).toUpperCase();

  async function codOrder(variantId: string, quantity: number) {
    const quote = await request(server())
      .post('/api/v1/checkout/quote')
      .set(as(customer))
      .send({
        items: [{ variantId, quantity }],
        contactName: 'Inventory List Test',
        contactPhone: `${PHONE_PREFIX}${String(Math.floor(Math.random() * 9000) + 1000)}`,
        shippingProvinceCode: '79',
        shippingWardCode: '26740',
        shippingAddress: '1 Le Loi',
      })
      .expect(201);
    quoteIds.push(quote.body.quoteId as string);
    await request(server())
      .post('/api/v1/checkout/orders/COD')
      .set(as(customer))
      .set('Idempotency-Key', `${IDEMPOTENCY_PREFIX}${randomUUID()}`)
      .send({ quoteId: quote.body.quoteId })
      .expect(201);
  }

  describe('GET /admin/inventory', () => {
    it('US-702: lists a Variant with SKU, product, stock and available; q matches the name with or without accents, and the SKU [TC-INV-007]', async () => {
      const tag = token();
      const [variantId] = await product(`Áo sơ mi trắng ${tag}`, [7]);
      await reservations.reserve(variantId, 2);
      const sku = (await prisma.productVariant.findUniqueOrThrow({ where: { id: variantId } })).sku;

      const accented = (await list({ q: `áo sơ mi trắng ${tag}` }).expect(200)).body;
      expect(accented.meta).toMatchObject({ page: 1, total: 1 });
      expect(accented.data).toEqual([
        expect.objectContaining({
          variantId,
          sku,
          productName: `Áo sơ mi trắng ${tag}`,
          stockQuantity: 7,
          reservedQuantity: 2,
          awaitingDispatchQuantity: 0,
          availableQuantity: 5,
          size: expect.objectContaining({ id: expect.any(String), code: expect.any(String) }),
          color: expect.objectContaining({ id: expect.any(String), code: expect.any(String) }),
        }),
      ]);
      expect((await list({ q: `AO SO MI TRANG ${tag}` }).expect(200)).body.data.map((r: StockRow) => r.variantId)).toEqual([variantId]);
      expect((await list({ q: sku.toLowerCase() }).expect(200)).body.data.map((r: StockRow) => r.variantId)).toEqual([variantId]);
      expect((await list({ q: sku }, staff).expect(200)).body.data).toHaveLength(1);
    });

    it('BR-INV-02: availableBelow keeps only Variants whose available quantity (after reservations) is below it, and counts Awaiting Dispatch from COD orders [TC-INV-008]', async () => {
      const tag = token();
      const [reserved, ordered, plenty] = await product(`Quần âu ${tag}`, [5, 4, 10]);
      await reservations.reserve(reserved, 2);
      await codOrder(ordered, 2);

      const below = (await list({ q: tag, availableBelow: 3 }).expect(200)).body;
      expect(below.data).toEqual([
        expect.objectContaining({ variantId: ordered, stockQuantity: 2, awaitingDispatchQuantity: 2, availableQuantity: 2 }),
      ]);
      const ids = (await list({ q: tag, availableBelow: 4 }).expect(200)).body.data.map((r: StockRow) => r.variantId);
      expect(ids.sort()).toEqual([reserved, ordered].sort());
      expect((await list({ q: tag }).expect(200)).body.data.map((r: StockRow) => r.variantId)).toContain(plenty);
    });

    it('BR-INV-02 AC02, AC06: the list and availableBelow count only ACTIVE reservations that have not expired [TC-RSV-005]', async () => {
      const tag = token();
      const [held, lapsed] = await product(`Áo vest ${tag}`, [5, 5]);
      await reservations.reserve(held, 2);
      await reservations.reserve(held, 4, { expiresAt: new Date(Date.now() - 60_000) });
      await reservations.reserve(lapsed, 5, { status: 'RELEASED' });
      await reservations.reserve(lapsed, 5, { status: 'EXPIRED' });

      const rows = (await list({ q: tag }).expect(200)).body.data as StockRow[];
      expect(rows).toEqual(
        expect.arrayContaining([
          expect.objectContaining({ variantId: held, stockQuantity: 5, reservedQuantity: 2, availableQuantity: 3 }),
          expect.objectContaining({ variantId: lapsed, stockQuantity: 5, reservedQuantity: 0, availableQuantity: 5 }),
        ]),
      );
      expect((await list({ q: tag, availableBelow: 4 }).expect(200)).body.data.map((r: StockRow) => r.variantId)).toEqual([held]);
      expect((await list({ q: tag, availableBelow: 3 }).expect(200)).body.data).toEqual([]);
    });

    it('pages in the database by SKU with no duplicate and no gap [TC-INV-009]', async () => {
      const tag = token();
      const variantIds = await product(`Gile ${tag}`, [1, 2, 3]);

      const first = (await list({ q: tag, limit: 2, page: 1 }).expect(200)).body;
      const second = (await list({ q: tag, limit: 2, page: 2 }).expect(200)).body;
      expect(first.meta).toMatchObject({ page: 1, limit: 2, total: 3, totalPages: 2 });
      const rows = [...first.data, ...second.data] as StockRow[];
      expect(rows.map((r) => r.variantId).sort()).toEqual([...variantIds].sort());
      expect(rows.map((r) => r.sku)).toEqual(rows.map((r) => r.sku).sort());
    });
  });

  describe('GET /admin/inventory/movements', () => {
    it('US-703: the ledger shows adjust, stock count and COD order newest first with SKU and actor name; filters by Variant, type and range [TC-INV-010]', async () => {
      const [variantId] = await product(`Vest ${token()}`, [5]);
      await request(server()).post(`/api/v1/admin/inventory/${variantId}/adjust`).set(as(admin)).send({ delta: 3, reason: 'RECEIPT' }).expect(201);
      const counted = await request(server())
        .post(`/api/v1/admin/inventory/${variantId}/counts`)
        .set(as(staff))
        .send({ physicalCount: 6 })
        .expect(201);
      await request(server()).post(`/api/v1/admin/inventory/counts/${counted.body.id}/confirm`).set(as(staff)).expect(201);
      await codOrder(variantId, 1);
      const sku = (await prisma.productVariant.findUniqueOrThrow({ where: { id: variantId } })).sku;
      const names = await prisma.user.findMany({ where: { id: { in: [admin.id, staff.id] } }, select: { id: true, fullName: true } });
      const nameOf = (id: string) => names.find((n) => n.id === id)?.fullName ?? null;

      const all = (await ledger({ variantId }, staff).expect(200)).body;
      expect(all.meta).toMatchObject({ total: 3 });
      expect(all.data).toEqual([
        expect.objectContaining({ variantId, sku, type: 'SALE', quantityDelta: -1, actorUserId: null, actorName: null, orderId: expect.any(String) }),
        expect.objectContaining({
          type: 'STOCK_COUNT',
          reason: 'COUNT_CORRECTION',
          quantityDelta: -2,
          actorUserId: staff.id,
          actorName: nameOf(staff.id),
        }),
        expect.objectContaining({ type: 'RECEIPT', reason: 'RECEIPT', quantityDelta: 3, actorUserId: admin.id, actorName: nameOf(admin.id) }),
      ]);

      const sale = (all.data as MovementRow[])[0];
      expect((await ledger({ variantId, type: 'SALE' }).expect(200)).body.data.map((m: MovementRow) => m.id)).toEqual([sale.id]);
      expect((await ledger({ variantId, from: sale.createdAt }).expect(200)).body.data.map((m: MovementRow) => m.id)).toEqual([sale.id]);
      expect((await ledger({ variantId, to: sale.createdAt }).expect(200)).body.data.map((m: MovementRow) => m.type)).toEqual([
        'STOCK_COUNT',
        'RECEIPT',
      ]);
    });
  });

  describe('access and validation', () => {
    it('US-702: no token is 401, a Customer is 403, a bad limit, threshold, date or type is 400 [TC-INV-011]', async () => {
      await request(server()).get('/api/v1/admin/inventory').expect(401);
      await request(server()).get('/api/v1/admin/inventory/movements').expect(401);
      await list({}, customer).expect(403);
      await ledger({}, customer).expect(403);
      await list({ limit: 101 }).expect(400);
      await list({ availableBelow: -1 }).expect(400);
      await list({ availableBelow: 'abc' }).expect(400);
      await ledger({ from: 'not-a-date' }).expect(400);
      await ledger({ type: 'TRANSFER' }).expect(400);
      await ledger({ limit: 101 }).expect(400);
    });
  });
});
