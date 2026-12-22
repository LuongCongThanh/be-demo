import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { PrismaService } from '#src/infrastructure/database/prisma.service.js';
import { CatalogFixtures } from '../../support/catalog-fixtures.js';
import { createTestApp } from '../../support/create-test-app.js';
import { FakeImageStorage } from '../../support/fake-image-storage.js';
import { TestAccounts } from '../../support/test-accounts.js';

const CODE_PREFIX = 'E2EFAB';
const EMAIL_DOMAIN = '@fabrics.e2e-test.local';

describe('Admin — fabrics (e2e)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let accounts: TestAccounts;
  let catalog: CatalogFixtures;
  let adminToken: string;
  let staffToken: string;
  let customerToken: string;
  const storage = new FakeImageStorage();

  beforeAll(async () => {
    const created = await createTestApp({ imageStorage: storage });
    app = created.app;
    prisma = created.moduleFixture.get(PrismaService);
    accounts = new TestAccounts(app, created.moduleFixture, EMAIL_DOMAIN);
    adminToken = (await accounts.create('ADMIN')).token;
    staffToken = (await accounts.create('STAFF')).token;
    customerToken = (await accounts.create('CUSTOMER')).token;
    catalog = new CatalogFixtures(app, prisma, adminToken, CODE_PREFIX);
  });

  afterAll(async () => {
    await catalog.cleanup();
    await accounts.cleanup();
    await app.close();
  });

  const server = () => app.getHttpServer();
  const auth = (token: string) => ({ Authorization: `Bearer ${token}` });
  let seq = 0;
  const code = () => `${CODE_PREFIX}${Date.now().toString(36).toUpperCase()}${seq++}`;

  async function fabricBody(overrides: Record<string, unknown> = {}) {
    return {
      code: code(),
      name: 'Vitale Barberis Canonico',
      composition: '100% len merino',
      superGrade: 110,
      weightGramsPerMeter: 260,
      pattern: 'STRIPE',
      season: 'AUTUMN_WINTER',
      source: 'SUPPLIER_ORDER',
      colorId: await catalog.color(),
      ...overrides,
    };
  }

  async function createFabric(overrides: Record<string, unknown> = {}, status = 201, token = adminToken) {
    const res = await request(server())
      .post('/api/v1/admin/fabrics')
      .set(auth(token))
      .send(await fabricBody(overrides));
    if (res.status === 201) catalog.trackFabric(res.body.id);
    expect(res.status).toBe(status);
    return res;
  }

  describe('create, edit and read', () => {
    it('BR-CAT-24.1: ADMIN creates, edits and reads a fabric with every field and no meters [TC-FAB-001]', async () => {
      const created = await createFabric();
      expect(created.body).toMatchObject({
        composition: '100% len merino',
        superGrade: 110,
        weightGramsPerMeter: 260,
        pattern: 'STRIPE',
        season: 'AUTUMN_WINTER',
        source: 'SUPPLIER_ORDER',
        imageUrl: null,
        isHidden: false,
      });
      expect(created.body.color).toMatchObject({ id: expect.any(String), code: expect.any(String), hex: '#123456' });
      // BR-CAT-24.5: không có số mét còn lại hay định mức.
      expect(Object.keys(created.body).sort()).toEqual([
        'code',
        'color',
        'composition',
        'id',
        'imageUrl',
        'isHidden',
        'name',
        'pattern',
        'season',
        'source',
        'superGrade',
        'weightGramsPerMeter',
      ]);

      const id = created.body.id as string;
      const edited = await request(server())
        .patch(`/api/v1/admin/fabrics/${id}`)
        .set(auth(adminToken))
        .send({ composition: '90% len, 10% cashmere', superGrade: null, season: 'ALL_SEASON' })
        .expect(200);
      expect(edited.body).toMatchObject({ composition: '90% len, 10% cashmere', superGrade: null, season: 'ALL_SEASON', code: created.body.code });

      const read = await request(server()).get(`/api/v1/admin/fabrics/${id}`).set(auth(staffToken)).expect(200);
      expect(read.body).toMatchObject({ id, composition: '90% len, 10% cashmere' });
    });

    it.each([
      ['Super 79', { superGrade: 79 }],
      ['Super 251', { superGrade: 251 }],
      ['a weight of 0 grams per metre', { weightGramsPerMeter: 0 }],
      ['an unknown pattern', { pattern: 'PAISLEY' }],
      ['an unknown season', { season: 'MONSOON' }],
      ['a lowercase code', { code: 'vbc-1' }],
    ])('BR-CAT-24.1: %s is 400 [TC-FAB-001]', async (_label, overrides) => {
      await createFabric(overrides, 400);
    });

    it('BR-CAT-24.1: Super 80 and 250 and a weight of 1 gram per metre are accepted [TC-FAB-001]', async () => {
      await createFabric({ superGrade: 80 });
      await createFabric({ superGrade: 250, weightGramsPerMeter: 1 });
    });

    it('BR-CAT-11: a hidden or unknown color is 400; a fabric keeps a color hidden later [TC-FAB-001]', async () => {
      const hiddenColor = await catalog.color();
      await prisma.color.update({ where: { id: hiddenColor }, data: { isHidden: true } });
      await createFabric({ colorId: hiddenColor }, 400);
      await createFabric({ colorId: '00000000-0000-4000-8000-000000000000' }, 400);

      const colorId = await catalog.color();
      const fabric = await createFabric({ colorId });
      await prisma.color.update({ where: { id: colorId }, data: { isHidden: true } });
      await request(server()).patch(`/api/v1/admin/fabrics/${fabric.body.id}`).set(auth(adminToken)).send({ name: 'Đổi tên', colorId }).expect(200);
      await request(server()).patch(`/api/v1/admin/fabrics/${fabric.body.id}`).set(auth(adminToken)).send({ colorId: hiddenColor }).expect(400);
    });

    it('BR-CAT-24.1: a duplicate code is 409 [TC-FAB-001]', async () => {
      const first = await createFabric();
      await createFabric({ code: first.body.code }, 409);
    });

    it('BR-CAT-24.1: an image is attached via presign + PATCH and cleared with null [TC-FAB-001]', async () => {
      const id = (await createFabric()).body.id as string;
      const signed = await request(server())
        .post(`/api/v1/admin/fabrics/${id}/image/presign`)
        .set(auth(adminToken))
        .send({ contentType: 'image/webp', size: 1024 })
        .expect(201);
      expect(signed.body.storageKey).toMatch(new RegExp(`^fabrics/${id}/`));

      await request(server())
        .patch(`/api/v1/admin/fabrics/${id}/image`)
        .set(auth(adminToken))
        .send({ storageKey: signed.body.storageKey })
        .expect(200);
      expect((await prisma.fabric.findUniqueOrThrow({ where: { id } })).imageStorageKey).toBe(signed.body.storageKey);

      await request(server())
        .patch(`/api/v1/admin/fabrics/${id}/image`)
        .set(auth(adminToken))
        .send({ storageKey: `products/${id}/00000000-0000-4000-8000-000000000000` })
        .expect(400);

      await request(server()).patch(`/api/v1/admin/fabrics/${id}/image`).set(auth(adminToken)).send({ storageKey: null }).expect(200);
      expect((await prisma.fabric.findUniqueOrThrow({ where: { id } })).imageStorageKey).toBeNull();
    });
  });

  describe('hide and delete', () => {
    it('BR-CAT-24.3: a hidden fabric stays in the admin list and leaves the public list [TC-FAB-003]', async () => {
      const id = (await createFabric()).body.id as string;
      await request(server()).patch(`/api/v1/admin/fabrics/${id}`).set(auth(adminToken)).send({ isHidden: true }).expect(200);

      const admin = await request(server()).get('/api/v1/admin/fabrics').set(auth(staffToken)).expect(200);
      expect(admin.body.find((f: { id: string }) => f.id === id)).toMatchObject({ isHidden: true });
      const visible = await request(server()).get('/api/v1/fabrics').expect(200);
      expect(visible.body.map((f: { id: string }) => f.id)).not.toContain(id);
    });

    it('BR-CAT-24.4: a fabric a product lists is 409 on delete and stays; an unused one is deleted [TC-FAB-003]', async () => {
      const used = (await createFabric()).body.id as string;
      const productId = await catalog.draftProduct();
      await prisma.productFabric.create({ data: { productId, fabricId: used } });
      await request(server()).delete(`/api/v1/admin/fabrics/${used}`).set(auth(adminToken)).expect(409);
      expect(await prisma.fabric.count({ where: { id: used } })).toBe(1);

      const unused = (await createFabric()).body.id as string;
      await request(server()).delete(`/api/v1/admin/fabrics/${unused}`).set(auth(adminToken)).expect(204);
      expect(await prisma.fabric.count({ where: { id: unused } })).toBe(0);
      await request(server()).delete(`/api/v1/admin/fabrics/${unused}`).set(auth(adminToken)).expect(404);
    });
  });

  describe('permissions', () => {
    it('BR-CAT-24.1: STAFF reads but cannot write; a customer cannot read [TC-FAB-004]', async () => {
      const id = (await createFabric()).body.id as string;
      await request(server()).get('/api/v1/admin/fabrics').set(auth(staffToken)).expect(200);
      await createFabric({}, 403, staffToken);
      await request(server()).patch(`/api/v1/admin/fabrics/${id}`).set(auth(staffToken)).send({ isHidden: true }).expect(403);
      await request(server()).delete(`/api/v1/admin/fabrics/${id}`).set(auth(staffToken)).expect(403);
      await request(server()).get('/api/v1/admin/fabrics').set(auth(customerToken)).expect(403);
      await request(server()).get('/api/v1/admin/fabrics').expect(401);
    });
  });

  describe('audit (ADR 0005, ticket 89)', () => {
    /** Các dòng audit của một bản ghi, theo thứ tự ghi. */
    const auditRows = (entityId: string) => prisma.auditLog.findMany({ where: { entityId }, orderBy: [{ createdAt: 'asc' }, { id: 'asc' }] });
    const adminId = async () => (await prisma.user.findFirstOrThrow({ where: { email: { endsWith: EMAIL_DOMAIN }, role: 'ADMIN' } })).id;

    it('TC-AUD-014: create, update, image and delete of a fabric each add one row naming the actor', async () => {
      const id = (await createFabric()).body.id as string;
      await request(server()).patch(`/api/v1/admin/fabrics/${id}`).set(auth(adminToken)).send({ name: 'Đổi tên audit' }).expect(200);
      const signed = await request(server())
        .post(`/api/v1/admin/fabrics/${id}/image/presign`)
        .set(auth(adminToken))
        .send({ contentType: 'image/webp', size: 1024 })
        .expect(201);
      await request(server())
        .patch(`/api/v1/admin/fabrics/${id}/image`)
        .set(auth(adminToken))
        .send({ storageKey: signed.body.storageKey })
        .expect(200);
      await request(server()).delete(`/api/v1/admin/fabrics/${id}`).set(auth(adminToken)).expect(204);

      const rows = await auditRows(id);
      expect(rows.map(({ entityType, action }) => `${entityType}:${action}`)).toEqual([
        'fabric:fabric.create',
        'fabric:fabric.update',
        'fabric:fabric.image-update',
        'fabric:fabric.delete',
      ]);
      const actor = await adminId();
      expect(rows.every((row) => row.actorUserId === actor && typeof row.requestId === 'string')).toBe(true);
      expect(rows[1]).toMatchObject({ before: { name: 'Vitale Barberis Canonico' }, after: { name: 'Đổi tên audit' } });
      expect(rows[2]).toMatchObject({ before: { imageStorageKey: null }, after: { imageStorageKey: signed.body.storageKey } });
    });

    it('TC-AUD-019: a duplicate code (409), a STAFF write (403) and a delete of a listed fabric (409) add no row', async () => {
      const first = await createFabric();
      const used = await catalog.fabric();
      await prisma.productFabric.create({ data: { productId: await catalog.draftProduct(), fabricId: used } });
      const count = () => prisma.auditLog.count({ where: { entityType: 'fabric', actor: { email: { endsWith: EMAIL_DOMAIN } } } });
      const before = await count();

      await createFabric({ code: first.body.code }, 409);
      await createFabric({}, 403, staffToken);
      await request(server()).delete(`/api/v1/admin/fabrics/${used}`).set(auth(adminToken)).expect(409);

      expect(await count()).toBe(before);
    });
  });
});
