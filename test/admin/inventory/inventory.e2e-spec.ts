import { randomUUID } from 'node:crypto';
import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { PrismaService } from '#src/infrastructure/database/prisma.service.js';
import { CatalogFixtures } from '../../support/catalog-fixtures.js';
import { createTestApp } from '../../support/create-test-app.js';
import { ReservationFixtures } from '../../support/reservation-fixtures.js';
import { TestAccounts, type TestAccount } from '../../support/test-accounts.js';

const EMAIL_DOMAIN = '@inventory-http.e2e-test.local';
const CODE_PREFIX = 'E2IN';
const PHONE_PREFIX = '0999111';
const IDEMPOTENCY_PREFIX = 'inventory-http-e2e-';

type Count = {
  id: string;
  physicalCount: number;
  onShelfAtCount: number;
  awaitingAtCount: number;
  discrepancy: number;
  confirmedAt: string | null;
};

describe('Inventory — Back-office over HTTP (e2e)', () => {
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
    reservations = new ReservationFixtures(prisma, '0999883');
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
  const read = (variantId: string, account = admin) => request(server()).get(`/api/v1/admin/inventory/${variantId}`).set(as(account));
  const adjust = (variantId: string, body: Record<string, unknown>, account = admin) =>
    request(server()).post(`/api/v1/admin/inventory/${variantId}/adjust`).set(as(account)).send(body);
  const count = (variantId: string, physicalCount: unknown, account = admin) =>
    request(server()).post(`/api/v1/admin/inventory/${variantId}/counts`).set(as(account)).send({ physicalCount });
  const confirm = (countId: string, account = admin) => request(server()).post(`/api/v1/admin/inventory/counts/${countId}/confirm`).set(as(account));

  /** Biến thể có tồn `stock`; `reserved` > 0 là một Giữ hàng ACTIVE còn hạn của một đơn online khác (ADR 0003). */
  async function variant(stock: number, reserved = 0) {
    const productId = await catalog.activeProduct();
    const variantId = await catalog.variant(productId, { stock });
    if (reserved) await reservations.reserve(variantId, reserved);
    return variantId;
  }

  const quantity = async (variantId: string) => (await prisma.inventory.findUniqueOrThrow({ where: { variantId } })).quantity;
  const movements = (variantId: string) => prisma.inventoryMovement.findMany({ where: { variantId }, orderBy: { createdAt: 'asc' } });

  /** A real COD order for `units` of the Variant: stock moves to Awaiting Dispatch (no hand-made rows). */
  async function codOrder(variantId: string, units: number) {
    const quoteId = await quoteFor([{ variantId, quantity: units }]);
    await placeOrder(quoteId).expect(201);
  }

  async function quoteFor(items: { variantId: string; quantity: number }[]) {
    const quote = await request(server())
      .post('/api/v1/checkout/quote')
      .set(as(customer))
      .send({
        items,
        contactName: 'Inventory Test',
        contactPhone: `${PHONE_PREFIX}${String(Math.floor(Math.random() * 9000) + 1000)}`,
        shippingProvinceCode: '79',
        shippingWardCode: '26740',
        shippingAddress: '1 Le Loi',
      })
      .expect(201);
    quoteIds.push(quote.body.quoteId as string);
    return quote.body.quoteId as string;
  }

  const placeOrder = (quoteId: string) =>
    request(server())
      .post('/api/v1/checkout/orders/COD')
      .set(as(customer))
      .set('Idempotency-Key', `${IDEMPOTENCY_PREFIX}${randomUUID()}`)
      .send({ quoteId });

  describe('COD order', () => {
    it('BR-INV-09: a COD order of two Variants writes exactly one SALE movement per Variant, tied to the order [TC-INV-001]', async () => {
      const first = await variant(5);
      const second = await variant(3, 1);

      const quoteId = await quoteFor([
        { variantId: first, quantity: 2 },
        { variantId: second, quantity: 1 },
      ]);
      const placed = await placeOrder(quoteId).expect(201);
      const order = await prisma.order.findFirstOrThrow({ where: { quoteId }, select: { id: true } });

      expect(Object.keys(placed.body)).not.toContain('movements');
      expect(await movements(first)).toEqual([
        expect.objectContaining({
          type: 'SALE',
          orderId: order.id,
          quantityDelta: -2,
          beforeQuantity: 5,
          afterQuantity: 3,
          actorUserId: null,
          reason: null,
        }),
      ]);
      expect(await movements(second)).toEqual([
        expect.objectContaining({
          type: 'SALE',
          orderId: order.id,
          quantityDelta: -1,
          beforeQuantity: 3,
          afterQuantity: 2,
        }),
      ]);
      // Ticket 88: the movement no longer copies a reserved counter; the other order's reservation is untouched.
      expect((await movements(second))[0]).not.toHaveProperty('beforeReserved');
      expect(
        await read(second)
          .expect(200)
          .then((res) => res.body),
      ).toEqual({
        stockQuantity: 2,
        reservedQuantity: 1,
        availableQuantity: 1,
        maximumDecrease: 1,
      });
    });

    it('BR-INV-09: an order refused for insufficient stock writes no movement and keeps the stock [TC-INV-002]', async () => {
      const first = await variant(5);
      const second = await variant(2);
      const quoteId = await quoteFor([
        { variantId: first, quantity: 1 },
        { variantId: second, quantity: 2 },
      ]);
      await adjust(second, { delta: -1, reason: 'DAMAGED' }).expect(201);

      await placeOrder(quoteId).expect(409);

      expect(await quantity(first)).toBe(5);
      expect(await quantity(second)).toBe(1);
      expect((await movements(first)).filter((m) => m.type === 'SALE')).toEqual([]);
      expect((await movements(second)).filter((m) => m.type === 'SALE')).toEqual([]);
    });
  });

  describe('read', () => {
    it('BR-INV-02: returns stock, reserved, available and maximum decrease; 404 without a stock row; 401, 403 Customer, 200 Staff [TC-INV-005]', async () => {
      const variantId = await variant(5, 2);

      const res = await read(variantId).expect(200);
      expect(res.body).toEqual({ stockQuantity: 5, reservedQuantity: 2, availableQuantity: 3, maximumDecrease: 3 });
      await read(randomUUID()).expect(404);
      await request(server()).get(`/api/v1/admin/inventory/${variantId}`).expect(401);
      await read(variantId, customer).expect(403);
      await read(variantId, staff).expect(200);
    });

    it('BR-INV-02 AC06: reservedQuantity is the total of ACTIVE reservations that have not expired, from the rows [TC-RSV-004]', async () => {
      const variantId = await variant(9);
      await reservations.reserve(variantId, 2);
      await reservations.reserve(variantId, 1);
      await reservations.reserve(variantId, 5, { expiresAt: new Date(Date.now() - 60_000) });
      await reservations.reserve(variantId, 4, { status: 'RELEASED' });
      await reservations.reserve(variantId, 3, { status: 'CONVERTED' });

      expect((await read(variantId).expect(200)).body).toEqual({ stockQuantity: 9, reservedQuantity: 3, availableQuantity: 6, maximumDecrease: 6 });
      await adjust(variantId, { delta: -7, reason: 'DAMAGED' }).expect(409);
      expect((await adjust(variantId, { delta: 1, reason: 'RECEIPT' }).expect(201)).body).toEqual({
        stockQuantity: 10,
        reservedQuantity: 3,
        availableQuantity: 7,
        maximumDecrease: 7,
      });
    });
  });

  describe('adjust', () => {
    it('BR-INV-09: a stock receipt adds the delta and writes one RECEIPT movement with the caller as actor', async () => {
      const variantId = await variant(4);

      const res = await adjust(variantId, { delta: 6, reason: 'RECEIPT' }).expect(201);
      expect(res.body).toEqual({ stockQuantity: 10, reservedQuantity: 0, availableQuantity: 10, maximumDecrease: 10 });

      expect(await quantity(variantId)).toBe(10);
      expect(await movements(variantId)).toEqual([
        expect.objectContaining({
          type: 'RECEIPT',
          reason: 'RECEIPT',
          note: null,
          orderId: null,
          quantityDelta: 6,
          beforeQuantity: 4,
          afterQuantity: 10,
          actorUserId: admin.id,
        }),
      ]);
    });

    it('US-701 AC2: a missing reason, a reason outside the list, OTHER without a note and a non-integer delta are 400; delta 0 is 409 [TC-INV-003]', async () => {
      const variantId = await variant(4);

      await adjust(variantId, { delta: 1 }).expect(400);
      await adjust(variantId, { delta: 1, reason: 'Supplier delivery' }).expect(400);
      await adjust(variantId, { delta: 1, reason: 'OTHER' }).expect(400);
      await adjust(variantId, { delta: 1, reason: 'OTHER', note: '  ' }).expect(400);
      await adjust(variantId, { delta: 1.5, reason: 'RECEIPT' }).expect(400);
      await adjust(variantId, { delta: 0, reason: 'RECEIPT' }).expect(409);
      expect(await movements(variantId)).toEqual([]);

      await adjust(variantId, { delta: -1, reason: 'OTHER', note: 'Gift for a partner' }).expect(201);
      expect(await movements(variantId)).toEqual([expect.objectContaining({ type: 'ADJUSTMENT', reason: 'OTHER', note: 'Gift for a partner' })]);
    });

    it('BR-INV-11: stock 5 with 2 reserved refuses −4 naming the maximum 3 and changes nothing; −3 leaves 2', async () => {
      const variantId = await variant(5, 2);

      const refused = await adjust(variantId, { delta: -4, reason: 'DAMAGED' }).expect(409);
      expect(refused.body.message).toContain('3');
      expect(await quantity(variantId)).toBe(5);
      expect(await movements(variantId)).toEqual([]);

      await adjust(variantId, { delta: -3, reason: 'DAMAGED' }).expect(201);
      expect(await quantity(variantId)).toBe(2);
    });

    it('US-701: Staff adjusts with OPERATIONS_INVENTORY_MANAGE, counts and confirms; Customer is 403 [TC-INV-004]', async () => {
      const variantId = await variant(3);

      await adjust(variantId, { delta: 1, reason: 'COUNT_CORRECTION' }, customer).expect(403);
      await adjust(variantId, { delta: 1, reason: 'COUNT_CORRECTION' }, staff).expect(201);
      await adjust(variantId, { delta: 1, reason: 'RECEIPT' }, admin).expect(201);
      expect(await quantity(variantId)).toBe(5);
      const created = (await count(variantId, 6, staff).expect(201)).body as Count;
      await confirm(created.id, staff).expect(201);
      expect((await movements(variantId)).map((m) => m.actorUserId)).toEqual([staff.id, admin.id, staff.id]);
    });
  });

  describe('stock count', () => {
    it('creates a count with the snapshot and discrepancy without touching stock; negative or fractional is 400; unknown Variant 404', async () => {
      const variantId = await variant(8);

      const res = await count(variantId, 6).expect(201);
      expect(res.body as Count).toMatchObject({
        physicalCount: 6,
        onShelfAtCount: 8,
        awaitingAtCount: 0,
        discrepancy: -2,
        confirmedAt: null,
      });
      expect(await quantity(variantId)).toBe(8);
      await count(variantId, -1).expect(400);
      await count(variantId, 2.5).expect(400);
      await count(randomUUID(), 1).expect(404);
    });

    it('BR-INV-12: the discrepancy uses the stock at confirmation, and the movement names the count', async () => {
      const variantId = await variant(10);
      const created = (await count(variantId, 9).expect(201)).body as Count;
      await adjust(variantId, { delta: 2, reason: 'RECEIPT' }).expect(201);

      const confirmed = (await confirm(created.id).expect(201)).body as Count;

      expect(confirmed).toMatchObject({ onShelfAtCount: 12, discrepancy: -3 });
      expect(await quantity(variantId)).toBe(9);
      expect((await movements(variantId)).at(-1)).toMatchObject({
        type: 'STOCK_COUNT',
        reason: 'COUNT_CORRECTION',
        note: `Stock count confirmation ${created.id}`,
        quantityDelta: -3,
      });
    });

    it('BR-INV-12: with a COD order of 2 awaiting dispatch, a count of stock + 2 confirms without changing stock', async () => {
      const variantId = await variant(10);
      await codOrder(variantId, 2);
      const onShelf = await quantity(variantId);

      const created = (await count(variantId, onShelf + 2).expect(201)).body as Count;
      expect(created).toMatchObject({ awaitingAtCount: 2, discrepancy: 0 });
      await confirm(created.id).expect(201);

      expect(await quantity(variantId)).toBe(onShelf);
    });

    it('BR-INV-11: a count decrease above the sellable quantity is 409; the count stays unconfirmed with no movement', async () => {
      const variantId = await variant(5, 4);
      const created = (await count(variantId, 2).expect(201)).body as Count;

      await confirm(created.id).expect(409);

      expect((await prisma.inventoryStockCount.findUniqueOrThrow({ where: { id: created.id } })).confirmedAt).toBeNull();
      expect(await movements(variantId)).toEqual([]);
    });

    it('confirming twice returns the same count; two concurrent confirms both succeed, stock changes once with one movement', async () => {
      const variantId = await variant(10);
      const first = (await count(variantId, 7).expect(201)).body as Count;
      const again = await confirm(first.id).expect(201);
      const twice = await confirm(first.id).expect(201);
      expect(twice.body).toEqual(again.body);

      const second = (await count(variantId, 5).expect(201)).body as Count;
      const statuses = (await Promise.all([confirm(second.id), confirm(second.id)])).map((res) => res.status);

      expect(statuses).toEqual([201, 201]);
      expect(await quantity(variantId)).toBe(5);
      expect((await movements(variantId)).filter((m) => m.note === `Stock count confirmation ${second.id}`)).toHaveLength(1);
    });

    it('an unknown countId is 404', async () => {
      await confirm(randomUUID()).expect(404);
    });

    it('a variantId or countId that is not a UUID is 400, never a server error [TC-INV-006]', async () => {
      expect((await read('not-a-uuid')).status).toBe(400);
      expect((await adjust('not-a-uuid', { delta: 1, reason: 'RECEIPT' })).status).toBe(400);
      expect((await count('not-a-uuid', 1)).status).toBe(400);
      expect((await confirm('not-a-uuid')).status).toBe(400);
      expect((await request(server()).get('/api/v1/admin/inventory/movements?variantId=not-a-uuid').set(as(admin))).status).toBe(400);
    });
  });
});
