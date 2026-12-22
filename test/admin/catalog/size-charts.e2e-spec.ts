import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { PrismaService } from '#src/infrastructure/database/prisma.service.js';
import { CatalogFixtures } from '../../support/catalog-fixtures.js';
import { createTestApp } from '../../support/create-test-app.js';
import { TestAccounts } from '../../support/test-accounts.js';

const CODE_PREFIX = 'E2ESZC';
const EMAIL_DOMAIN = '@size-charts.e2e-test.local';
const JACKET_ROW = { CHEST: 96.5, WAIST: 82, SHOULDER_WIDTH: 45, SLEEVE_LENGTH: 63.5 };

describe('Admin — size charts (e2e)', () => {
  let app: INestApplication;
  let accounts: TestAccounts;
  let catalog: CatalogFixtures;
  let adminToken: string;
  let staffToken: string;
  let prisma: PrismaService;

  beforeAll(async () => {
    const created = await createTestApp();
    app = created.app;
    accounts = new TestAccounts(app, created.moduleFixture, EMAIL_DOMAIN);
    adminToken = (await accounts.create('ADMIN')).token;
    staffToken = (await accounts.create('STAFF')).token;
    prisma = created.moduleFixture.get(PrismaService);
    catalog = new CatalogFixtures(app, prisma, adminToken, CODE_PREFIX);
  });

  afterAll(async () => {
    await catalog.cleanup();
    await accounts.cleanup();
    await app.close();
  });

  const server = () => app.getHttpServer();
  const auth = (token: string) => ({ Authorization: `Bearer ${token}` });

  const chartUrl = (garmentType: string, gender: string) => `/api/v1/admin/size-charts/${garmentType}/${gender}`;
  const putRow = (garmentType: string, gender: string, sizeId: string, values: Record<string, unknown>, token = adminToken) =>
    request(server())
      .put(`${chartUrl(garmentType, gender)}/sizes/${sizeId}`)
      .set(auth(token))
      .send({ values });
  const getChart = (garmentType: string, gender: string, token = adminToken) => request(server()).get(chartUrl(garmentType, gender)).set(auth(token));
  const rowOf = (body: { rows: { sizeId: string }[] }, sizeId: string) => body.rows.find((row) => row.sizeId === sizeId);

  it('BR-CAT-23: Admin sets a size row in cm and reads it back [TC-SIZECHART-001]', async () => {
    const sizeId = await catalog.size();

    const put = await putRow('JACKET', 'MEN', sizeId, JACKET_ROW).expect(200);
    expect(put.body).toMatchObject({ garmentType: 'JACKET', gender: 'MEN', columns: ['CHEST', 'WAIST', 'SHOULDER_WIDTH', 'SLEEVE_LENGTH'] });

    const res = await getChart('JACKET', 'MEN').expect(200);
    expect(rowOf(res.body, sizeId)).toMatchObject({ isHidden: false, values: JACKET_ROW });
    const women = await getChart('JACKET', 'WOMEN').expect(200);
    expect(rowOf(women.body, sizeId)).toBeUndefined();

    await putRow('JACKET', 'MEN', sizeId, { ...JACKET_ROW, CHEST: 98 }).expect(200);
    expect(rowOf((await getChart('JACKET', 'MEN').expect(200)).body, sizeId)).toMatchObject({ values: { ...JACKET_ROW, CHEST: 98 } });

    await request(server())
      .delete(`${chartUrl('JACKET', 'MEN')}/sizes/${sizeId}`)
      .set(auth(adminToken))
      .expect(204);
    expect(rowOf((await getChart('JACKET', 'MEN').expect(200)).body, sizeId)).toBeUndefined();
    await request(server())
      .delete(`${chartUrl('JACKET', 'MEN')}/sizes/${sizeId}`)
      .set(auth(adminToken))
      .expect(404);
  });

  it('BR-CAT-23: Staff reads a chart but gets 403 on writes [TC-SIZECHART-002]', async () => {
    const sizeId = await catalog.size();
    await putRow('TROUSERS', 'WOMEN', sizeId, { WAIST: 70, HIP: 94.5, INSEAM: 78 }).expect(200);

    const res = await getChart('TROUSERS', 'WOMEN', staffToken).expect(200);
    expect(rowOf(res.body, sizeId)).toMatchObject({ values: { WAIST: 70, HIP: 94.5, INSEAM: 78 } });
    await putRow('TROUSERS', 'WOMEN', sizeId, { WAIST: 71, HIP: 95, INSEAM: 78 }, staffToken).expect(403);
    await request(server())
      .delete(`${chartUrl('TROUSERS', 'WOMEN')}/sizes/${sizeId}`)
      .set(auth(staffToken))
      .expect(403);
    await request(server()).get(chartUrl('TROUSERS', 'WOMEN')).expect(401);
  });

  it('BR-CAT-23: 96.3 cm, a missing or extra column, SUIT or KIDS returns 400 and saves nothing [TC-SIZECHART-003]', async () => {
    const sizeId = await catalog.size();
    await putRow('WAISTCOAT', 'MEN', sizeId, { CHEST: 92, WAIST: 80 }).expect(200);

    await putRow('WAISTCOAT', 'MEN', sizeId, { CHEST: 96.3, WAIST: 80 }).expect(400);
    await putRow('WAISTCOAT', 'MEN', sizeId, { CHEST: 93 }).expect(400);
    await putRow('WAISTCOAT', 'MEN', sizeId, { CHEST: 93, WAIST: 80, HIP: 100 }).expect(400);
    await putRow('WAISTCOAT', 'MEN', sizeId, { CHEST: -1, WAIST: 80 }).expect(400);
    await putRow('SUIT', 'MEN', sizeId, { CHEST: 93, WAIST: 80 }).expect(400);
    await putRow('WAISTCOAT', 'KIDS', sizeId, { CHEST: 93, WAIST: 80 }).expect(400);
    await getChart('SUIT', 'MEN').expect(400);
    await putRow('WAISTCOAT', 'MEN', '00000000-0000-0000-0000-000000000000', { CHEST: 93, WAIST: 80 }).expect(404);

    const res = await getChart('WAISTCOAT', 'MEN').expect(200);
    expect(rowOf(res.body, sizeId)).toMatchObject({ values: { CHEST: 92, WAIST: 80 } });
  });

  it('BR-CAT-23: a hidden size keeps its row and can still be edited [TC-SIZECHART-004]', async () => {
    const sizeId = await catalog.size();
    await putRow('SHIRT', 'MEN', sizeId, { NECK: 39.5, CHEST: 100, WAIST: 88, SLEEVE_LENGTH: 64 }).expect(200);
    await request(server()).patch(`/api/v1/admin/sizes/${sizeId}`).set(auth(adminToken)).send({ isHidden: true }).expect(200);

    const res = await getChart('SHIRT', 'MEN').expect(200);
    expect(rowOf(res.body, sizeId)).toMatchObject({ isHidden: true, values: { NECK: 39.5, CHEST: 100, WAIST: 88, SLEEVE_LENGTH: 64 } });
    await putRow('SHIRT', 'MEN', sizeId, { NECK: 40, CHEST: 100, WAIST: 88, SLEEVE_LENGTH: 64 }).expect(200);
    expect(rowOf((await getChart('SHIRT', 'MEN').expect(200)).body, sizeId)).toMatchObject({ isHidden: true, values: { NECK: 40 } });
  });

  describe('audit (ADR 0005, ticket 89)', () => {
    /** Các dòng audit của một bản ghi, theo thứ tự ghi. */
    const auditRows = (entityId: string) => prisma.auditLog.findMany({ where: { entityId }, orderBy: [{ createdAt: 'asc' }, { id: 'asc' }] });
    const adminId = async () => (await prisma.user.findFirstOrThrow({ where: { email: { endsWith: EMAIL_DOMAIN }, role: 'ADMIN' } })).id;

    it('TC-AUD-016: upserting and deleting a size row add one row each, keyed by chart and size, values in mm', async () => {
      const sizeId = await catalog.size();
      const entityId = `JACKET:MEN:${sizeId}`;
      await putRow('JACKET', 'MEN', sizeId, JACKET_ROW).expect(200);
      await putRow('JACKET', 'MEN', sizeId, { ...JACKET_ROW, CHEST: 98 }).expect(200);
      await request(server())
        .delete(`${chartUrl('JACKET', 'MEN')}/sizes/${sizeId}`)
        .set(auth(adminToken))
        .expect(204);
      await request(server())
        .delete(`${chartUrl('JACKET', 'MEN')}/sizes/${sizeId}`)
        .set(auth(adminToken))
        .expect(404);

      const rows = await auditRows(entityId);
      expect(rows.map(({ entityType, action }) => `${entityType}:${action}`)).toEqual([
        'size-chart-row:size-chart-row.upsert',
        'size-chart-row:size-chart-row.upsert',
        'size-chart-row:size-chart-row.delete',
      ]);
      const actor = await adminId();
      expect(rows.every((row) => row.actorUserId === actor)).toBe(true);
      expect(rows[0]).toMatchObject({ before: {}, after: { CHEST: 965, WAIST: 820, SHOULDER_WIDTH: 450, SLEEVE_LENGTH: 635 } });
      expect(rows[1]).toMatchObject({ before: { CHEST: 965 }, after: { CHEST: 980 } });
      expect(rows[2]).toMatchObject({ before: { CHEST: 980, WAIST: 820, SHOULDER_WIDTH: 450, SLEEVE_LENGTH: 635 } });
    });
  });
});
