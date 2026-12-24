import { randomUUID } from 'node:crypto';
import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { PrismaService } from '#src/infrastructure/database/prisma.service.js';
import { createTestApp } from '../../support/create-test-app.js';
import { TestAccounts, type TestAccount } from '../../support/test-accounts.js';

const EMAIL_DOMAIN = '@me-addresses.e2e-test.local';
/** Mã ngoài danh mục thật, xoá sau khi chạy. */
const INACTIVE_PROVINCE = '903';
const INACTIVE_WARD = '90399';

type Address = { id: string; isDefault: boolean; addressLine: string };

describe('Me — Customer addresses (e2e)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let accounts: TestAccounts;
  let staff: TestAccount;

  const removeInactiveUnits = async () => {
    await prisma.ward.deleteMany({ where: { OR: [{ code: INACTIVE_WARD }, { provinceCode: INACTIVE_PROVINCE }] } });
    await prisma.province.deleteMany({ where: { code: INACTIVE_PROVINCE } });
  };

  beforeAll(async () => {
    const created = await createTestApp();
    app = created.app;
    prisma = created.moduleFixture.get(PrismaService);
    await removeInactiveUnits();
    await prisma.province.create({
      data: { code: INACTIVE_PROVINCE, name: 'Tỉnh Đã Bỏ', isActive: false, wards: { create: { code: '90301', name: 'Xã Còn Lại' } } },
    });
    await prisma.ward.create({ data: { code: INACTIVE_WARD, provinceCode: '79', name: 'Phường Đã Bỏ', isActive: false } });
    accounts = new TestAccounts(app, created.moduleFixture, EMAIL_DOMAIN);
    staff = await accounts.create('STAFF');
  });

  afterAll(async () => {
    // Địa chỉ xoá theo tài khoản (cascade).
    await accounts.cleanup();
    await removeInactiveUnits();
    await app.close();
  });

  const server = () => app.getHttpServer();
  const as = (account: TestAccount) => ({ Authorization: `Bearer ${account.token}` });
  const address = (overrides: Record<string, unknown> = {}) => ({
    fullName: 'Nguyen Van A',
    phone: '0912345678',
    provinceCode: '79',
    provinceName: 'TP Ho Chi Minh',
    wardCode: '26740',
    wardName: 'Phuong Sai Gon',
    addressLine: `${randomUUID().slice(0, 4)} Le Loi`,
    ...overrides,
  });
  const create = (account: TestAccount, body: Record<string, unknown> = address()) =>
    request(server()).post('/api/v1/me/addresses').set(as(account)).send(body);
  const list = async (account: TestAccount) => (await request(server()).get('/api/v1/me/addresses').set(as(account)).expect(200)).body as Address[];

  it('POST is 201 and GET lists only the caller’s addresses', async () => {
    const owner = await accounts.create('CUSTOMER');
    const other = await accounts.create('CUSTOMER');

    const created = (await create(owner).expect(201)).body as Address;
    const ownerAddresses = await list(owner);

    expect(created).not.toHaveProperty('userId');
    expect(ownerAddresses.map((a) => a.id)).toEqual([created.id]);
    expect(ownerAddresses[0]).not.toHaveProperty('userId');
    expect(await list(other)).toEqual([]);
  });

  it('isDefault on create or update leaves exactly one default address', async () => {
    const owner = await accounts.create('CUSTOMER');
    const first = (await create(owner, address({ isDefault: true })).expect(201)).body as Address;
    const second = (await create(owner, address({ isDefault: true })).expect(201)).body as Address;
    expect((await list(owner)).filter((a) => a.isDefault).map((a) => a.id)).toEqual([second.id]);

    await request(server())
      .patch(`/api/v1/me/addresses/${first.id}`)
      .set(as(owner))
      .send(address({ isDefault: true }))
      .expect(200);

    expect((await list(owner)).filter((a) => a.isDefault).map((a) => a.id)).toEqual([first.id]);
  });

  it('PATCH with every field is 200; PATCH and DELETE of another Customer’s address are 404', async () => {
    const owner = await accounts.create('CUSTOMER');
    const other = await accounts.create('CUSTOMER');
    const mine = (await create(owner).expect(201)).body as Address;

    const updated = await request(server())
      .patch(`/api/v1/me/addresses/${mine.id}`)
      .set(as(owner))
      .send(address({ addressLine: '99 Hai Ba Trung' }))
      .expect(200);
    expect(updated.body).not.toHaveProperty('userId');
    expect(updated.body.addressLine).toBe('99 Hai Ba Trung');

    await request(server()).patch(`/api/v1/me/addresses/${mine.id}`).set(as(other)).send(address()).expect(404);
    await request(server()).delete(`/api/v1/me/addresses/${mine.id}`).set(as(other)).expect(404);
    expect((await list(owner)).map((a) => a.addressLine)).toEqual(['99 Hai Ba Trung']);
  });

  it('DELETE is 204; deleting again is 404', async () => {
    const owner = await accounts.create('CUSTOMER');
    const mine = (await create(owner).expect(201)).body as Address;

    await request(server()).delete(`/api/v1/me/addresses/${mine.id}`).set(as(owner)).expect(204);
    await request(server()).delete(`/api/v1/me/addresses/${mine.id}`).set(as(owner)).expect(404);
  });

  it('400: a missing provinceCode, a phone off the pattern, a field over its length', async () => {
    const owner = await accounts.create('CUSTOMER');
    const { provinceCode: _omit, ...withoutProvince } = address();

    for (const body of [
      withoutProvince,
      address({ phone: 'abc' }),
      address({ addressLine: 'x'.repeat(501) }),
      address({ provinceCode: 'x'.repeat(21) }),
    ]) {
      await create(owner, body).expect(400);
    }
    expect(await list(owner)).toEqual([]);
  });

  const REFUSED_CODES = [
    [{ provinceCode: '99' }, 'invalid_province'],
    [{ provinceCode: INACTIVE_PROVINCE, wardCode: '90301' }, 'invalid_province'],
    [{ wardCode: '26734' }, 'invalid_ward'],
    [{ wardCode: INACTIVE_WARD }, 'invalid_ward'],
    [{ wardCode: '00004' }, 'invalid_ward'],
  ] as const;

  it('BR-ORD-04: POST with a missing, unknown or inactive province or ward, or a ward of another province, is 400 and saves nothing [TC-ADM-008]', async () => {
    const owner = await accounts.create('CUSTOMER');

    for (const missing of ['provinceCode', 'wardCode']) {
      const { body } = await create(owner, address({ [missing]: undefined })).expect(400);
      expect(JSON.stringify(body.message)).toContain(missing);
    }
    for (const [codes, code] of REFUSED_CODES) {
      expect((await create(owner, address(codes)).expect(400)).body).toMatchObject({ statusCode: 400, code });
    }
    expect(await list(owner)).toEqual([]);
  });

  it('BR-ORD-04: PATCH with refused codes is 400 with its code and leaves the address as it was [TC-ADM-009]', async () => {
    const owner = await accounts.create('CUSTOMER');
    const mine = (await create(owner).expect(201)).body as Address;

    for (const [codes, code] of REFUSED_CODES) {
      const response = await request(server())
        .patch(`/api/v1/me/addresses/${mine.id}`)
        .set(as(owner))
        .send(address({ ...codes, isDefault: true }))
        .expect(400);
      expect(response.body).toMatchObject({ statusCode: 400, code });
    }
    expect(await list(owner)).toEqual([mine]);
  });

  it('is 401 without a token and 403 for Staff', async () => {
    await request(server()).get('/api/v1/me/addresses').expect(401);
    await request(server()).post('/api/v1/me/addresses').send(address()).expect(401);
    await request(server()).get('/api/v1/me/addresses').set(as(staff)).expect(403);
    await create(staff).expect(403);
  });

  it('TC-UUID-001: an addressId that is not a UUID is a bad request, never a server error', async () => {
    const owner = await accounts.create('CUSTOMER');

    expect((await request(server()).patch('/api/v1/me/addresses/not-a-uuid').set(as(owner)).send(address())).status).toBe(400);
    expect((await request(server()).delete('/api/v1/me/addresses/not-a-uuid').set(as(owner))).status).toBe(400);
  });
});
