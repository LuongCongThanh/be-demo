import { randomUUID } from 'node:crypto';
import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { PrismaService } from '#src/infrastructure/database/prisma.service.js';
import { Permission } from '#src/security/contracts/permission.enum.js';
import { createTestApp } from '../../support/create-test-app.js';
import { TestAccounts, type TestAccount } from '../../support/test-accounts.js';
import { VoucherFixtures } from '../../support/voucher-fixtures.js';

const EMAIL_DOMAIN = '@vouchers.e2e-test.local';
const CODE_PREFIX = 'E2VO';
const DAY = 24 * 60 * 60_000;

describe('Vouchers — Back-office (e2e)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let accounts: TestAccounts;
  let fixtures: VoucherFixtures;
  let admin: TestAccount;
  let staff: TestAccount;
  let viewer: TestAccount;
  const createdCodes: string[] = [];

  beforeAll(async () => {
    const created = await createTestApp();
    app = created.app;
    prisma = created.moduleFixture.get(PrismaService);
    accounts = new TestAccounts(app, created.moduleFixture, EMAIL_DOMAIN);
    admin = await accounts.create('ADMIN');
    staff = await accounts.create('STAFF');
    viewer = await accounts.withPermissions([Permission.PRICING_VOUCHER_VIEW]);
    fixtures = new VoucherFixtures(prisma, CODE_PREFIX);
  });

  afterAll(async () => {
    await prisma.voucher.deleteMany({ where: { code: { in: createdCodes } } });
    await fixtures.cleanup();
    await accounts.cleanup();
    await app.close();
  });

  const server = () => app.getHttpServer();
  const as = (account: TestAccount) => ({ Authorization: `Bearer ${account.token}` });
  const iso = (offsetMs: number) => new Date(Date.now() + offsetMs).toISOString();
  const uniqueCode = (tag = '') => `${CODE_PREFIX}${tag}${randomUUID().slice(0, 6).toUpperCase()}`;

  function body(overrides: Record<string, unknown> = {}) {
    return { code: uniqueCode(), type: 'FIXED', value: 20_000, startsAt: iso(-DAY), endsAt: iso(DAY), ...overrides };
  }

  async function post(payload: Record<string, unknown>, account = admin) {
    const res = await request(server()).post('/api/v1/admin/vouchers').set(as(account)).send(payload);
    if (res.status === 201) createdCodes.push(res.body.code as string);
    return res;
  }

  describe('permissions', () => {
    it('is 401 without a token, 403 for Staff on every route; view-only reads but cannot change', async () => {
      const voucher = await fixtures.create(admin.id);
      const routes = [
        ['get', '/admin/vouchers'],
        ['get', `/admin/vouchers/${voucher.id}`],
        ['post', '/admin/vouchers'],
        ['patch', `/admin/vouchers/${voucher.id}`],
        ['delete', `/admin/vouchers/${voucher.id}`],
      ] as const;

      for (const [method, path] of routes) {
        await request(server())[method](`/api/v1${path}`).send({}).expect(401);
        await request(server())[method](`/api/v1${path}`).set(as(staff)).send({}).expect(403);
      }
      await request(server()).get('/api/v1/admin/vouchers').set(as(viewer)).expect(200);
      await request(server()).get(`/api/v1/admin/vouchers/${voucher.id}`).set(as(viewer)).expect(200);
      for (const [method, path] of routes.slice(2)) {
        await request(server())[method](`/api/v1${path}`).set(as(viewer)).send(body()).expect(403);
      }
      expect(await prisma.voucher.findUnique({ where: { id: voucher.id } })).not.toBeNull();
    });
  });

  describe('create', () => {
    it('BR-VCH-09: stores the code upper case; the same code in another case is 409; a malformed code is 400', async () => {
      const lower = uniqueCode('L').toLowerCase();

      const created = await post(body({ code: lower }));
      expect(created.status).toBe(201);
      expect(created.body.code).toBe(lower.toUpperCase());
      expect((await post(body({ code: lower.toUpperCase() }))).status).toBe(409);
      for (const code of ['ab', 'has space', 'bad!chars', 'x'.repeat(33)]) {
        expect((await post(body({ code }))).status).toBe(400);
      }
    });

    it('BR-VCH-03: PERCENT above 100, maxDiscount on FIXED, endsAt not after startsAt and a missing field are 400', async () => {
      const startsAt = iso(DAY);
      for (const payload of [
        body({ type: 'PERCENT', value: 101 }),
        body({ type: 'FIXED', value: 10_000, maxDiscount: 5_000 }),
        body({ startsAt, endsAt: startsAt }),
        { code: uniqueCode(), type: 'FIXED', value: 10_000, endsAt: iso(DAY) },
      ]) {
        expect((await post(payload)).status).toBe(400);
      }
      const ok = await post(body({ type: 'PERCENT', value: 100, maxDiscount: 50_000 }));
      expect(ok.status).toBe(201);
    });
  });

  describe('read', () => {
    it('lists with { data, meta }, filters q by part of the code in any case and by status; limit 101 is 400', async () => {
      const tag = randomUUID().slice(0, 6).toUpperCase();
      const active = (await post(body({ code: `${CODE_PREFIX}Q${tag}A` }))).body as { id: string };
      const upcoming = (await post(body({ code: `${CODE_PREFIX}Q${tag}B`, startsAt: iso(DAY), endsAt: iso(2 * DAY) })))
        .body as { id: string };
      const list = (query: Record<string, string | number>) =>
        request(server()).get('/api/v1/admin/vouchers').query(query).set(as(admin));

      const byCode = await list({ q: `q${tag}`.toLowerCase(), limit: 100 }).expect(200);
      expect(byCode.body).toMatchObject({ data: expect.any(Array), meta: expect.objectContaining({ total: 2 }) });
      expect((byCode.body.data as { id: string }[]).map((v) => v.id).sort()).toEqual([active.id, upcoming.id].sort());

      const onlyUpcoming = await list({ q: `Q${tag}`, status: 'UPCOMING' }).expect(200);
      expect((onlyUpcoming.body.data as { id: string; status: string }[]).map((v) => [v.id, v.status])).toEqual([
        [upcoming.id, 'UPCOMING'],
      ]);
      await list({ limit: 101 }).expect(400);
    });

    it('GET /:id is 200, and 404 for an unknown id', async () => {
      const voucher = await fixtures.create(admin.id);

      const found = await request(server()).get(`/api/v1/admin/vouchers/${voucher.id}`).set(as(admin)).expect(200);
      expect(found.body).toMatchObject({ id: voucher.id, code: voucher.code, usedCount: 0 });
      await request(server()).get(`/api/v1/admin/vouchers/${randomUUID()}`).set(as(admin)).expect(404);
    });
  });

  describe('update and delete', () => {
    const patch = (id: string, payload: Record<string, unknown>) =>
      request(server()).patch(`/api/v1/admin/vouchers/${id}`).set(as(admin)).send(payload);

    it('BR-VCH-11: an unused Voucher changes every field; sending code is 400', async () => {
      const voucher = await fixtures.create(admin.id);

      const res = await patch(voucher.id, {
        type: 'PERCENT',
        value: 15,
        maxDiscount: 40_000,
        minSubtotal: 200_000,
        totalLimit: 50,
        perBuyerLimit: 2,
        startsAt: iso(-DAY),
        endsAt: iso(3 * DAY),
        isActive: false,
      }).expect(200);

      expect(res.body).toMatchObject({
        type: 'PERCENT',
        value: 15,
        maxDiscount: 40_000,
        minSubtotal: 200_000,
        totalLimit: 50,
        perBuyerLimit: 2,
        isActive: false,
      });
      await patch(voucher.id, { code: uniqueCode() }).expect(400);
    });

    it('BR-VCH-11: a used Voucher refuses locked fields (409) and accepts endsAt, totalLimit, perBuyerLimit, isActive; totalLimit below uses 400; null on a not-null field 400', async () => {
      // Lượt dùng tính theo `used_count` (service khoá theo cột này); `voucher_usages` cần một đơn thật nên không chèn ở đây.
      const voucher = await fixtures.create(admin.id, { usedCount: 3, totalLimit: 10 });

      for (const locked of [
        { value: 30_000 },
        { type: 'PERCENT', value: 10 },
        { minSubtotal: 1 },
        { startsAt: iso(-2 * DAY) },
      ]) {
        await patch(voucher.id, locked).expect(409);
      }
      const res = await patch(voucher.id, {
        endsAt: iso(5 * DAY),
        totalLimit: 3,
        perBuyerLimit: 1,
        isActive: false,
      }).expect(200);
      expect(res.body).toMatchObject({ totalLimit: 3, perBuyerLimit: 1, isActive: false });
      await patch(voucher.id, { totalLimit: 2 }).expect(400);
      for (const field of ['endsAt', 'isActive']) {
        await patch(voucher.id, { [field]: null }).expect(400);
      }
    });

    it('delete: unused 204; used 409; unknown 404', async () => {
      const unused = await fixtures.create(admin.id);
      const used = await fixtures.create(admin.id, { usedCount: 1 });
      const remove = (id: string) => request(server()).delete(`/api/v1/admin/vouchers/${id}`).set(as(admin));

      await remove(unused.id).expect(204);
      await remove(used.id).expect(409);
      await remove(randomUUID()).expect(404);
      expect(await prisma.voucher.findUnique({ where: { id: unused.id } })).toBeNull();
    });
  });
});
