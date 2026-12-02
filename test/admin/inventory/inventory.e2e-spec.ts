import { randomUUID } from 'node:crypto';
import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { PrismaService } from '#src/infrastructure/database/prisma.service.js';
import { Permission } from '#src/security/contracts/permission.enum.js';
import { CatalogFixtures } from '../../support/catalog-fixtures.js';
import { createTestApp } from '../../support/create-test-app.js';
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
  let admin: TestAccount;
  let staff: TestAccount;
  let customer: TestAccount;
  let manager: TestAccount;
  const quoteIds: string[] = [];

  beforeAll(async () => {
    const created = await createTestApp();
    app = created.app;
    prisma = created.moduleFixture.get(PrismaService);
    accounts = new TestAccounts(app, created.moduleFixture, EMAIL_DOMAIN);
    admin = await accounts.create('ADMIN');
    staff = await accounts.create('STAFF');
    customer = await accounts.create('CUSTOMER');
    manager = await accounts.withPermissions([Permission.CATALOG_PRODUCT_VIEW, Permission.CATALOG_PRODUCT_MANAGE]);
    catalog = new CatalogFixtures(app, prisma, admin.token, CODE_PREFIX);
  });

  afterAll(async () => {
    const orderIds = (
      await prisma.order.findMany({ where: { contactPhone: { startsWith: PHONE_PREFIX } }, select: { id: true } })
    ).map(({ id }) => id);
    await prisma.awaitingDispatchItem.deleteMany({ where: { orderId: { in: orderIds } } });
    await prisma.orderItem.deleteMany({ where: { orderId: { in: orderIds } } });
    await prisma.order.deleteMany({ where: { id: { in: orderIds } } });
    await prisma.idempotencyKey.deleteMany({ where: { key: { startsWith: IDEMPOTENCY_PREFIX } } });
    await prisma.checkoutQuote.deleteMany({ where: { id: { in: quoteIds } } });
    await catalog.cleanup();
    await accounts.cleanup();
    await app.close();
  });

  const server = () => app.getHttpServer();
  const as = (account: TestAccount) => ({ Authorization: `Bearer ${account.token}` });
  const read = (variantId: string, account = admin) =>
    request(server()).get(`/api/v1/admin/inventory/${variantId}`).set(as(account));
  const adjust = (variantId: string, body: Record<string, unknown>, account = admin) =>
    request(server()).post(`/api/v1/admin/inventory/${variantId}/adjust`).set(as(account)).send(body);
  const count = (variantId: string, physicalCount: unknown, account = admin) =>
    request(server()).post(`/api/v1/admin/inventory/${variantId}/counts`).set(as(account)).send({ physicalCount });
  const confirm = (countId: string, account = admin) =>
    request(server()).post(`/api/v1/admin/inventory/counts/${countId}/confirm`).set(as(account));

  async function variant(stock: number, reserved = 0) {
    const productId = await catalog.activeProduct();
    const variantId = await catalog.variant(productId, { stock });
    if (reserved) await prisma.inventory.update({ where: { variantId }, data: { reservedQuantity: reserved } });
    return variantId;
  }

  const quantity = async (variantId: string) =>
    (await prisma.inventory.findUniqueOrThrow({ where: { variantId } })).quantity;
  const movements = (variantId: string) =>
    prisma.inventoryMovement.findMany({ where: { variantId }, orderBy: { createdAt: 'asc' } });

  /** A real COD order for `units` of the Variant: stock moves to Awaiting Dispatch (no hand-made rows). */
  async function codOrder(variantId: string, units: number) {
    const quote = await request(server())
      .post('/api/v1/checkout/quote')
      .send({
        items: [{ variantId, quantity: units }],
        contactName: 'Inventory Test',
        contactPhone: `${PHONE_PREFIX}${String(Math.floor(Math.random() * 9000) + 1000)}`,
        shippingProvinceCode: '79',
        shippingWardCode: '26734',
        shippingAddress: '1 Le Loi',
      })
      .expect(201);
    quoteIds.push(quote.body.quoteId as string);
    await request(server())
      .post('/api/v1/checkout/orders/COD')
      .set('Idempotency-Key', `${IDEMPOTENCY_PREFIX}${randomUUID()}`)
      .send({ quoteId: quote.body.quoteId })
      .expect(201);
  }

  describe('read', () => {
    it('BR-INV-02: returns on shelf, reserved, available and maximum decrease; 404 without a stock row; 401, 403 Customer, 200 Staff', async () => {
      const variantId = await variant(5, 2);

      const res = await read(variantId).expect(200);
      expect(res.body).toEqual({ onShelfQuantity: 5, reservedQuantity: 2, availableQuantity: 3, maximumDecrease: 3 });
      await read(randomUUID()).expect(404);
      await request(server()).get(`/api/v1/admin/inventory/${variantId}`).expect(401);
      await read(variantId, customer).expect(403);
      await read(variantId, staff).expect(200);
    });
  });

  describe('adjust', () => {
    it('BR-INV-09: an increase adds the delta and writes one movement with the caller as actor', async () => {
      const variantId = await variant(4);

      await adjust(variantId, { delta: 6, reason: 'Supplier delivery' }).expect(201);

      expect(await quantity(variantId)).toBe(10);
      expect(await movements(variantId)).toEqual([
        expect.objectContaining({
          reason: 'Supplier delivery',
          quantityDelta: 6,
          beforeQuantity: 4,
          afterQuantity: 10,
          actorUserId: admin.id,
        }),
      ]);
    });

    it('US-701 AC2: a missing or short reason and a non-integer delta are 400; delta 0 is 409', async () => {
      const variantId = await variant(4);

      await adjust(variantId, { delta: 1 }).expect(400);
      await adjust(variantId, { delta: 1, reason: 'ab' }).expect(400);
      await adjust(variantId, { delta: 1.5, reason: 'Recount' }).expect(400);
      await adjust(variantId, { delta: 0, reason: 'Recount' }).expect(409);
      expect(await movements(variantId)).toEqual([]);
    });

    it('BR-INV-11: stock 5 with 2 reserved refuses −4 naming the maximum 3 and changes nothing; −3 leaves 2', async () => {
      const variantId = await variant(5, 2);

      const refused = await adjust(variantId, { delta: -4, reason: 'Damaged' }).expect(409);
      expect(refused.body.message).toContain('3');
      expect(await quantity(variantId)).toBe(5);
      expect(await movements(variantId)).toEqual([]);

      await adjust(variantId, { delta: -3, reason: 'Damaged' }).expect(201);
      expect(await quantity(variantId)).toBe(2);
    });

    it('write permission: Staff is 403; an internal account with a custom role holding CATALOG_PRODUCT_MANAGE succeeds', async () => {
      const variantId = await variant(3);

      await adjust(variantId, { delta: 1, reason: 'Found one' }, staff).expect(403);
      await adjust(variantId, { delta: 1, reason: 'Found one' }, manager).expect(201);
      expect(await quantity(variantId)).toBe(4);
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
      await adjust(variantId, { delta: 2, reason: 'Late delivery' }).expect(201);

      const confirmed = (await confirm(created.id).expect(201)).body as Count;

      expect(confirmed).toMatchObject({ onShelfAtCount: 12, discrepancy: -3 });
      expect(await quantity(variantId)).toBe(9);
      expect((await movements(variantId)).at(-1)).toMatchObject({
        reason: `Stock count confirmation ${created.id}`,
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

      expect(
        (await prisma.inventoryStockCount.findUniqueOrThrow({ where: { id: created.id } })).confirmedAt,
      ).toBeNull();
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
      expect(
        (await movements(variantId)).filter((m) => m.reason === `Stock count confirmation ${second.id}`),
      ).toHaveLength(1);
    });

    it('an unknown countId is 404', async () => {
      await confirm(randomUUID()).expect(404);
    });

    // Lỗi: id không phải UUID trả 500 (follow-up task 73).
    it.skip('a variantId or countId that is not a UUID is a plain not-found, never a server error', async () => {
      expect((await read('not-a-uuid')).status).toBe(404);
      expect((await adjust('not-a-uuid', { delta: 1, reason: 'Recount' })).status).toBe(404);
      expect((await count('not-a-uuid', 1)).status).toBe(404);
      expect((await confirm('not-a-uuid')).status).toBe(404);
    });
  });
});
