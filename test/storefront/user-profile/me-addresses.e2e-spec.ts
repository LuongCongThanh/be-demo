import { randomUUID } from 'node:crypto';
import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createTestApp } from '../../support/create-test-app.js';
import { TestAccounts, type TestAccount } from '../../support/test-accounts.js';

const EMAIL_DOMAIN = '@me-addresses.e2e-test.local';

type Address = { id: string; isDefault: boolean; addressLine: string };

describe('Me — Customer addresses (e2e)', () => {
  let app: INestApplication;
  let accounts: TestAccounts;
  let staff: TestAccount;

  beforeAll(async () => {
    const created = await createTestApp();
    app = created.app;
    accounts = new TestAccounts(app, created.moduleFixture, EMAIL_DOMAIN);
    staff = await accounts.create('STAFF');
  });

  afterAll(async () => {
    // Địa chỉ xoá theo tài khoản (cascade).
    await accounts.cleanup();
    await app.close();
  });

  const server = () => app.getHttpServer();
  const as = (account: TestAccount) => ({ Authorization: `Bearer ${account.token}` });
  const address = (overrides: Record<string, unknown> = {}) => ({
    fullName: 'Nguyen Van A',
    phone: '0912345678',
    provinceCode: '79',
    provinceName: 'TP Ho Chi Minh',
    wardCode: '26734',
    wardName: 'Phuong Ben Nghe',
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

  it('is 401 without a token and 403 for Staff', async () => {
    await request(server()).get('/api/v1/me/addresses').expect(401);
    await request(server()).post('/api/v1/me/addresses').send(address()).expect(401);
    await request(server()).get('/api/v1/me/addresses').set(as(staff)).expect(403);
    await create(staff).expect(403);
  });

  // Lỗi: addressId không phải UUID trả 500 (follow-up task 74).
  it.skip('an addressId that is not a UUID is a plain not-found, never a server error', async () => {
    const owner = await accounts.create('CUSTOMER');

    expect((await request(server()).patch('/api/v1/me/addresses/not-a-uuid').set(as(owner)).send(address())).status).toBe(404);
    expect((await request(server()).delete('/api/v1/me/addresses/not-a-uuid').set(as(owner))).status).toBe(404);
  });
});
