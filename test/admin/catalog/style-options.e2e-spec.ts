import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { PrismaService } from '#src/infrastructure/database/prisma.service.js';
import { createTestApp } from '../../support/create-test-app.js';
import { TestAccounts } from '../../support/test-accounts.js';

const NAME_PREFIX = 'E2E style option';
const EMAIL_DOMAIN = '@style-options.e2e-test.local';

describe('Admin — lapel and collar styles (e2e)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let accounts: TestAccounts;
  let adminToken: string;
  let staffToken: string;

  beforeAll(async () => {
    const created = await createTestApp();
    app = created.app;
    prisma = created.moduleFixture.get(PrismaService);
    accounts = new TestAccounts(app, created.moduleFixture, EMAIL_DOMAIN);
    adminToken = (await accounts.create('ADMIN')).token;
    staffToken = (await accounts.create('STAFF')).token;
  });

  afterAll(async () => {
    await prisma.styleOption.deleteMany({ where: { name: { startsWith: NAME_PREFIX } } });
    await accounts.cleanup();
    await app.close();
  });

  const server = () => app.getHttpServer();
  const auth = (token: string) => ({ Authorization: `Bearer ${token}` });
  const create = (path: string, name: string, token = adminToken) =>
    request(server())
      .post(`/api/v1/admin/${path}`)
      .set(auth(token))
      .send({ name: `${NAME_PREFIX} ${name}` });

  it.each(['lapel-styles', 'collar-styles'])('BR-CAT-25.4: ADMIN creates, renames, hides and lists a %s [TC-FAB-002]', async (path) => {
    const created = await create(path, 'Ve xuôi').expect(201);
    expect(created.body).toMatchObject({ name: `${NAME_PREFIX} Ve xuôi`, imageUrl: null, isHidden: false });
    const id = created.body.id as string;

    await request(server())
      .patch(`/api/v1/admin/${path}/${id}`)
      .set(auth(adminToken))
      .send({ name: `${NAME_PREFIX} Ve nhọn`, isHidden: true })
      .expect(200);
    const list = await request(server()).get(`/api/v1/admin/${path}`).set(auth(staffToken)).expect(200);
    expect(list.body.find((s: { id: string }) => s.id === id)).toMatchObject({ name: `${NAME_PREFIX} Ve nhọn`, isHidden: true });
  });

  it('BR-CAT-25.3: a lapel style is not listed, edited or deleted through the collar routes [TC-FAB-002]', async () => {
    const lapel = (await create('lapel-styles', 'Ve chỉ ở vest').expect(201)).body.id as string;
    const collars = await request(server()).get('/api/v1/admin/collar-styles').set(auth(adminToken)).expect(200);
    expect(collars.body.map((s: { id: string }) => s.id)).not.toContain(lapel);
    await request(server()).patch(`/api/v1/admin/collar-styles/${lapel}`).set(auth(adminToken)).send({ isHidden: true }).expect(404);
    await request(server()).delete(`/api/v1/admin/collar-styles/${lapel}`).set(auth(adminToken)).expect(404);
    expect(await prisma.styleOption.findUniqueOrThrow({ where: { id: lapel } })).toMatchObject({ kind: 'LAPEL', isHidden: false });
  });

  it.each(['lapel-styles', 'collar-styles'])(
    'BR-CAT-25.4: a %s model photo is attached via presign + PATCH and cleared with null [TC-FAB-002]',
    async (path) => {
      const id = (await create(path, 'Có ảnh').expect(201)).body.id as string;
      const signed = await request(server())
        .post(`/api/v1/admin/${path}/${id}/image/presign`)
        .set(auth(adminToken))
        .send({ contentType: 'image/jpeg', size: 2048 })
        .expect(201);
      expect(signed.body.storageKey).toMatch(new RegExp(`^style-options/${id}/`));

      await request(server())
        .patch(`/api/v1/admin/${path}/${id}/image`)
        .set(auth(adminToken))
        .send({ storageKey: signed.body.storageKey })
        .expect(200);
      expect((await prisma.styleOption.findUniqueOrThrow({ where: { id } })).imageStorageKey).toBe(signed.body.storageKey);
      await request(server()).patch(`/api/v1/admin/${path}/${id}/image`).set(auth(adminToken)).send({ storageKey: null }).expect(200);
      expect((await prisma.styleOption.findUniqueOrThrow({ where: { id } })).imageStorageKey).toBeNull();
    },
  );

  it.each(['lapel-styles', 'collar-styles'])('BR-CAT-25.4: a %s nothing references is deleted [TC-FAB-003]', async (path) => {
    const id = (await create(path, 'Xoá').expect(201)).body.id as string;
    await request(server()).delete(`/api/v1/admin/${path}/${id}`).set(auth(adminToken)).expect(204);
    expect(await prisma.styleOption.count({ where: { id } })).toBe(0);
  });

  it('BR-CAT-25.4: STAFF reads but cannot write; an empty name is 400 [TC-FAB-004]', async () => {
    await request(server()).get('/api/v1/admin/lapel-styles').set(auth(staffToken)).expect(200);
    await create('lapel-styles', 'staff', staffToken).expect(403);
    await request(server()).post('/api/v1/admin/lapel-styles').set(auth(adminToken)).send({ name: '  ' }).expect(400);
  });

  describe('audit (ADR 0005, ticket 89)', () => {
    /** Các dòng audit của một bản ghi, theo thứ tự ghi. */
    const auditRows = (entityId: string) => prisma.auditLog.findMany({ where: { entityId }, orderBy: [{ createdAt: 'asc' }, { id: 'asc' }] });
    const adminId = async () => (await prisma.user.findFirstOrThrow({ where: { email: { endsWith: EMAIL_DOMAIN }, role: 'ADMIN' } })).id;

    it.each(['lapel-styles', 'collar-styles'])('TC-AUD-015: create, update, image and delete of a %s each add one row', async (path) => {
      const id = (await create(path, 'Audit').expect(201)).body.id as string;
      await request(server()).patch(`/api/v1/admin/${path}/${id}`).set(auth(adminToken)).send({ isHidden: true }).expect(200);
      const signed = await request(server())
        .post(`/api/v1/admin/${path}/${id}/image/presign`)
        .set(auth(adminToken))
        .send({ contentType: 'image/jpeg', size: 2048 })
        .expect(201);
      await request(server())
        .patch(`/api/v1/admin/${path}/${id}/image`)
        .set(auth(adminToken))
        .send({ storageKey: signed.body.storageKey })
        .expect(200);
      await request(server()).delete(`/api/v1/admin/${path}/${id}`).set(auth(adminToken)).expect(204);

      const rows = await auditRows(id);
      expect(rows.map(({ action }) => action)).toEqual([
        'style-option.create',
        'style-option.update',
        'style-option.image-update',
        'style-option.delete',
      ]);
      const actor = await adminId();
      expect(rows.every((row) => row.entityType === 'style-option' && row.actorUserId === actor)).toBe(true);
      expect(rows[0].after).toMatchObject({ kind: path === 'lapel-styles' ? 'LAPEL' : 'COLLAR' });
      expect(rows[1]).toMatchObject({ before: { isHidden: false }, after: { isHidden: true } });
    });

    it('TC-AUD-019: a lapel id on the collar routes (404) adds no row', async () => {
      const lapel = (await create('lapel-styles', 'Audit 404').expect(201)).body.id as string;
      await request(server()).patch(`/api/v1/admin/collar-styles/${lapel}`).set(auth(adminToken)).send({ isHidden: true }).expect(404);
      await request(server()).delete(`/api/v1/admin/collar-styles/${lapel}`).set(auth(adminToken)).expect(404);
      expect((await auditRows(lapel)).map(({ action }) => action)).toEqual(['style-option.create']);
    });
  });
});
