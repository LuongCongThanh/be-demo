import { randomUUID } from 'node:crypto';
import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { PrismaService } from '#src/infrastructure/database/prisma.service.js';
import { CatalogFixtures } from '../../support/catalog-fixtures.js';
import { createTestApp } from '../../support/create-test-app.js';
import { TestAccounts, type TestAccount } from '../../support/test-accounts.js';

const EMAIL_DOMAIN = '@sale-prices.e2e-test.local';
const CODE_PREFIX = 'E2SP';
const HOUR = 60 * 60_000;
const DAY = 24 * HOUR;

type Sale = { id: string; variantId: string; price: number; startsAt: string; endsAt: string; status: string };

describe('Sale Prices — Back-office (e2e)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let accounts: TestAccounts;
  let catalog: CatalogFixtures;
  let admin: TestAccount;
  let staff: TestAccount;

  beforeAll(async () => {
    const created = await createTestApp();
    app = created.app;
    prisma = created.moduleFixture.get(PrismaService);
    accounts = new TestAccounts(app, created.moduleFixture, EMAIL_DOMAIN);
    admin = await accounts.create('ADMIN');
    staff = await accounts.create('STAFF');
    catalog = new CatalogFixtures(app, prisma, admin.token, CODE_PREFIX);
  });

  afterAll(async () => {
    await catalog.cleanup();
    await accounts.cleanup();
    await app.close();
  });

  const server = () => app.getHttpServer();
  const as = (account: TestAccount) => ({ Authorization: `Bearer ${account.token}` });
  const iso = (offsetMs: number) => new Date(Date.now() + offsetMs).toISOString();

  /** A Product with one Variant per price; returns the ids. */
  async function product(...prices: number[]) {
    const productId = await catalog.activeProduct();
    const variantIds: string[] = [];
    for (const price of prices) variantIds.push(await catalog.variant(productId, { price }));
    return { productId, variantIds };
  }

  const create = (productId: string, body: Record<string, unknown>, account = admin) =>
    request(server()).post(`/api/v1/admin/products/${productId}/sale-prices`).set(as(account)).send(body);

  async function sale(productId: string, variantId: string, body: Record<string, unknown> = {}): Promise<Sale> {
    const res = await create(productId, { variantIds: [variantId], price: 100_000, endsAt: iso(DAY), ...body }).expect(201);
    return (res.body as Sale[])[0] as Sale;
  }

  describe('permissions', () => {
    it('is 401 without a token and 403 for Staff on every route (sale prices are Admin-only); Admin reads', async () => {
      const { productId, variantIds } = await product(200_000);
      const existing = await sale(productId, variantIds[0] as string, { startsAt: iso(DAY), endsAt: iso(2 * DAY) });
      const routes = [
        ['get', `/admin/products/${productId}/sale-prices`],
        ['post', `/admin/products/${productId}/sale-prices`],
        ['patch', `/admin/sale-prices/${existing.id}`],
        ['post', `/admin/sale-prices/${existing.id}/end`],
        ['delete', `/admin/sale-prices/${existing.id}`],
      ] as const;

      for (const [method, path] of routes) {
        await request(server())[method](`/api/v1${path}`).send({}).expect(401);
        await request(server())[method](`/api/v1${path}`).set(as(staff)).send({}).expect(403);
      }
      await request(server()).get(`/api/v1/admin/products/${productId}/sale-prices`).set(as(admin)).expect(200);
      expect((await prisma.salePrice.findUniqueOrThrow({ where: { id: existing.id } })).price).toBe(100_000n);
    });
  });

  describe('create', () => {
    it('price gives one row per Variant; percentOff is per Variant, rounded down to the đồng', async () => {
      const { productId, variantIds } = await product(300_000, 199_999);

      const byPrice = await create(productId, { variantIds, price: 150_000, endsAt: iso(DAY) }).expect(201);
      expect((byPrice.body as Sale[]).map((row) => row.price)).toEqual([150_000, 150_000]);

      const other = await product(300_000, 199_999);
      const byPercent = await create(other.productId, {
        variantIds: other.variantIds,
        percentOff: 15,
        endsAt: iso(DAY),
      }).expect(201);
      const prices = Object.fromEntries((byPercent.body as Sale[]).map((row) => [row.variantId, row.price]));
      expect(prices).toEqual({ [other.variantIds[0] as string]: 255_000, [other.variantIds[1] as string]: 169_999 });
    });

    it('400: both or neither of price and percentOff, percentOff 0 or 100, endsAt not after startsAt, startsAt in the past, bad variantIds', async () => {
      const { productId, variantIds } = await product(200_000);
      const variantId = variantIds[0] as string;
      const base = { variantIds: [variantId], endsAt: iso(DAY) };

      for (const body of [
        { ...base, price: 100_000, percentOff: 10 },
        { ...base },
        { ...base, percentOff: 0 },
        { ...base, percentOff: 100 },
        { ...base, price: 100_000, startsAt: iso(2 * DAY), endsAt: iso(2 * DAY) },
        { ...base, price: 100_000, startsAt: iso(-HOUR) },
        { variantIds: [], price: 100_000, endsAt: iso(DAY) },
        { variantIds: [variantId, variantId], price: 100_000, endsAt: iso(DAY) },
        { variantIds: ['not-a-uuid'], price: 100_000, endsAt: iso(DAY) },
      ]) {
        await create(productId, body).expect(400);
      }
      expect(await prisma.salePrice.count({ where: { variantId } })).toBe(0);
    });

    it('BR-PRC-01: a price not below the Variant price is refused; a Variant of another Product or an unknown Product is 404', async () => {
      const { productId, variantIds } = await product(200_000);
      const other = await product(200_000);

      await create(productId, { variantIds, price: 200_000, endsAt: iso(DAY) }).expect(400);
      await create(productId, { variantIds: other.variantIds, price: 100_000, endsAt: iso(DAY) }).expect(404);
      await create(randomUUID(), { variantIds, price: 100_000, endsAt: iso(DAY) }).expect(404);
    });

    it('BR-PRC-02: an overlap with the same Variant is 409, an adjacent window is fine, and a batch with one overlap creates nothing', async () => {
      const { productId, variantIds } = await product(200_000, 200_000);
      const [first, second] = variantIds as [string, string];
      const existing = await sale(productId, first, { startsAt: iso(DAY), endsAt: iso(3 * DAY) });

      await create(productId, {
        variantIds: [first],
        price: 90_000,
        startsAt: iso(2 * DAY),
        endsAt: iso(4 * DAY),
      }).expect(409);
      await create(productId, {
        variantIds: [first],
        price: 90_000,
        startsAt: existing.endsAt,
        endsAt: iso(5 * DAY),
      }).expect(201);
      await create(productId, {
        variantIds: [second, first],
        price: 90_000,
        startsAt: iso(2 * DAY),
        endsAt: iso(4 * DAY),
      }).expect(409);
      expect(await prisma.salePrice.count({ where: { variantId: second } })).toBe(0);
    });

    it('BR-PRC-02: two concurrent overlapping creates on one Variant: one 201, one 409, one row', async () => {
      const { productId, variantIds } = await product(200_000);
      const body = { variantIds, price: 120_000, startsAt: iso(DAY), endsAt: iso(2 * DAY) };

      const statuses = (await Promise.all([create(productId, body), create(productId, body)])).map((res) => res.status).sort();

      expect(statuses).toEqual([201, 409]);
      expect(await prisma.salePrice.count({ where: { variantId: variantIds[0] } })).toBe(1);
    });
  });

  describe('list, update, end, delete', () => {
    it('lists newest startsAt first with the status at call time', async () => {
      const { productId, variantIds } = await product(200_000, 200_000, 200_000);
      const [a, b, c] = variantIds as [string, string, string];
      const ended = await sale(productId, a);
      await request(server()).post(`/api/v1/admin/sale-prices/${ended.id}/end`).set(as(admin)).expect(200);
      const active = await sale(productId, b);
      const upcoming = await sale(productId, c, { startsAt: iso(DAY), endsAt: iso(2 * DAY) });

      const res = await request(server()).get(`/api/v1/admin/products/${productId}/sale-prices`).set(as(admin)).expect(200);

      expect((res.body as Sale[]).map((row) => [row.id, row.status])).toEqual([
        [upcoming.id, 'UPCOMING'],
        [active.id, 'ACTIVE'],
        [ended.id, 'ENDED'],
      ]);
    });

    it('BR-PRC-06: upcoming changes price and window; active changes only endsAt; ended is 409; past endsAt 400; overlap 409; unknown 404', async () => {
      const { productId, variantIds } = await product(200_000, 200_000);
      const [a, b] = variantIds as [string, string];
      const patch = (id: string, body: Record<string, unknown>) =>
        request(server()).patch(`/api/v1/admin/sale-prices/${id}`).set(as(admin)).send(body);

      const upcoming = await sale(productId, a, { startsAt: iso(DAY), endsAt: iso(2 * DAY) });
      const changed = await patch(upcoming.id, { price: 110_000, startsAt: iso(2 * DAY), endsAt: iso(3 * DAY) }).expect(200);
      expect(changed.body).toMatchObject({ price: 110_000, status: 'UPCOMING' });

      const active = await sale(productId, b);
      await patch(active.id, { endsAt: iso(2 * DAY) }).expect(200);
      await patch(active.id, { price: 90_000 }).expect(409);
      await patch(active.id, { startsAt: iso(HOUR) }).expect(409);
      await patch(active.id, { endsAt: iso(-HOUR) }).expect(400);

      const later = await sale(productId, b, { startsAt: iso(5 * DAY), endsAt: iso(6 * DAY) });
      await patch(later.id, { startsAt: iso(DAY) }).expect(409);

      await request(server()).post(`/api/v1/admin/sale-prices/${active.id}/end`).set(as(admin)).expect(200);
      await patch(active.id, { endsAt: iso(3 * DAY) }).expect(409);
      await patch(randomUUID(), { endsAt: iso(DAY) }).expect(404);
    });

    it('end: active → 200 ENDED; upcoming 409; unknown 404', async () => {
      const { productId, variantIds } = await product(200_000, 200_000);
      const active = await sale(productId, variantIds[0] as string);
      const upcoming = await sale(productId, variantIds[1] as string, { startsAt: iso(DAY), endsAt: iso(2 * DAY) });

      const ended = await request(server()).post(`/api/v1/admin/sale-prices/${active.id}/end`).set(as(admin)).expect(200);
      expect(ended.body.status).toBe('ENDED');
      await request(server()).post(`/api/v1/admin/sale-prices/${upcoming.id}/end`).set(as(admin)).expect(409);
      await request(server()).post(`/api/v1/admin/sale-prices/${randomUUID()}/end`).set(as(admin)).expect(404);
    });

    it('delete: upcoming 204; active or ended 409; unknown 404', async () => {
      const { productId, variantIds } = await product(200_000, 200_000, 200_000);
      const upcoming = await sale(productId, variantIds[0] as string, { startsAt: iso(DAY), endsAt: iso(2 * DAY) });
      const active = await sale(productId, variantIds[1] as string);
      const ended = await sale(productId, variantIds[2] as string);
      await request(server()).post(`/api/v1/admin/sale-prices/${ended.id}/end`).set(as(admin)).expect(200);
      const remove = (id: string) => request(server()).delete(`/api/v1/admin/sale-prices/${id}`).set(as(admin));

      await remove(upcoming.id).expect(204);
      await remove(active.id).expect(409);
      await remove(ended.id).expect(409);
      await remove(randomUUID()).expect(404);
      expect(await prisma.salePrice.findUnique({ where: { id: upcoming.id } })).toBeNull();
    });
  });

  describe('effect on the storefront and on the Variant price', () => {
    it('BR-PRC-03: the storefront shows the sale price while it runs and the list price after it ends', async () => {
      const { productId, variantIds } = await product(200_000);
      const variantId = variantIds[0] as string;
      const running = await sale(productId, variantId, { price: 150_000 });
      const variantOf = async () => {
        const res = await request(server()).get(`/api/v1/products/${productId}`).expect(200);
        return (res.body.variants as { id: string; effectivePrice: number }[]).find((v) => v.id === variantId);
      };

      expect((await variantOf())?.effectivePrice).toBe(150_000);
      await request(server()).post(`/api/v1/admin/sale-prices/${running.id}/end`).set(as(admin)).expect(200);
      expect((await variantOf())?.effectivePrice).toBe(200_000);
    });

    it('BR-PRC-05: the Variant price cannot drop to or below an active or upcoming sale price', async () => {
      const { productId, variantIds } = await product(200_000, 200_000);
      const [active, upcoming] = variantIds as [string, string];
      await sale(productId, active, { price: 150_000 });
      await sale(productId, upcoming, { price: 120_000, startsAt: iso(DAY), endsAt: iso(2 * DAY) });
      const setPrice = (variantId: string, price: number) =>
        request(server()).patch(`/api/v1/admin/products/${productId}/variants/${variantId}`).set(as(admin)).send({ price });

      await setPrice(active, 150_000).expect(409);
      await setPrice(upcoming, 100_000).expect(409);
      await setPrice(active, 160_000).expect(200);
      expect((await prisma.productVariant.findUniqueOrThrow({ where: { id: upcoming } })).price).toBe(200_000n);
    });
  });

  describe('audit (ADR 0005, ticket 89)', () => {
    /** Các dòng audit của một bản ghi, theo thứ tự ghi. */
    const auditRows = (entityId: string) => prisma.auditLog.findMany({ where: { entityId }, orderBy: [{ createdAt: 'asc' }, { id: 'asc' }] });

    it('TC-AUD-010: create (one row per sale price), update, end and delete each add a row naming the actor', async () => {
      const { productId, variantIds } = await product(300_000, 250_000);
      const created = (await create(productId, { variantIds, price: 200_000, startsAt: iso(DAY), endsAt: iso(2 * DAY) }).expect(201)).body as Sale[];
      const [upcoming, other] = created as [Sale, Sale];
      await request(server()).patch(`/api/v1/admin/sale-prices/${upcoming.id}`).set(as(admin)).send({ price: 190_000 }).expect(200);
      await request(server()).delete(`/api/v1/admin/sale-prices/${upcoming.id}`).set(as(admin)).expect(204);
      const active = await sale(productId, variantIds[1] as string, { endsAt: iso(HOUR) });
      await request(server()).post(`/api/v1/admin/sale-prices/${active.id}/end`).set(as(admin)).expect(200);

      const rows = [...(await auditRows(upcoming.id)), ...(await auditRows(other.id)), ...(await auditRows(active.id))];
      expect(rows.map(({ entityType, action }) => `${entityType}:${action}`)).toEqual([
        'sale-price:sale-price.create',
        'sale-price:sale-price.update',
        'sale-price:sale-price.delete',
        'sale-price:sale-price.create',
        'sale-price:sale-price.create',
        'sale-price:sale-price.end',
      ]);
      expect(rows.every((row) => row.actorUserId === admin.id && typeof row.requestId === 'string')).toBe(true);
      expect(rows[1]).toMatchObject({ before: { price: 200_000 }, after: { price: 190_000 } });
      // Thứ tự Giá khuyến mãi trong response tạo không cố định: so với Biến thể của chính bản ghi bị xoá.
      expect(rows[2]).toMatchObject({ before: { variantId: upcoming.variantId, price: 190_000 } });
      expect(rows[5]).toMatchObject({ before: { endsAt: active.endsAt } });
    });

    it('TC-AUD-011: an overlapping period (409) and a Staff write (403) add no row', async () => {
      const { productId, variantIds } = await product(300_000);
      const variantId = variantIds[0] as string;
      await sale(productId, variantId, { startsAt: iso(DAY), endsAt: iso(3 * DAY) });
      const count = () => prisma.auditLog.count({ where: { entityType: 'sale-price', actorUserId: admin.id } });
      const before = await count();

      await create(productId, { variantIds: [variantId], price: 150_000, startsAt: iso(2 * DAY), endsAt: iso(4 * DAY) }).expect(409);
      await create(productId, { variantIds: [variantId], price: 150_000, startsAt: iso(5 * DAY), endsAt: iso(6 * DAY) }, staff).expect(403);

      expect(await count()).toBe(before);
      expect(await prisma.auditLog.count({ where: { actorUserId: staff.id } })).toBe(0);
    });
  });
});
