import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createTestApp } from '../../support/create-test-app.js';
import { TestAccounts, type TestAccount } from '../../support/test-accounts.js';

const EMAIL_DOMAIN = '@me-profile.e2e-test.local';

describe('Me — Customer profile (e2e)', () => {
  let app: INestApplication;
  let accounts: TestAccounts;
  let staff: TestAccount;
  let admin: TestAccount;

  beforeAll(async () => {
    const created = await createTestApp();
    app = created.app;
    accounts = new TestAccounts(app, created.moduleFixture, EMAIL_DOMAIN);
    staff = await accounts.create('STAFF');
    admin = await accounts.create('ADMIN');
  });

  afterAll(async () => {
    await accounts.cleanup();
    await app.close();
  });

  const server = () => app.getHttpServer();
  const patch = (account: TestAccount, body: Record<string, unknown>) =>
    request(server()).patch('/api/v1/me').set('Authorization', `Bearer ${account.token}`).send(body);
  const me = (account: TestAccount) => request(server()).get('/api/v1/me').set('Authorization', `Bearer ${account.token}`);

  it('PATCH /me changes fullName, phone and both locales; GET /me reflects it', async () => {
    const customer = await accounts.create('CUSTOMER');
    const changes = { fullName: 'Tran Thi B', phone: '0987654321', interfaceLocale: 'en', emailLocale: 'en' };

    const res = await patch(customer, changes).expect(200);

    expect(res.body).toMatchObject(changes);
    expect((await me(customer).expect(200)).body).toMatchObject(changes);
  });

  it('sending one field leaves the others as they were', async () => {
    const customer = await accounts.create('CUSTOMER');
    const before = (await me(customer).expect(200)).body as Record<string, unknown>;

    await patch(customer, { interfaceLocale: 'en' }).expect(200);

    expect((await me(customer).expect(200)).body).toEqual({ ...before, interfaceLocale: 'en' });
  });

  it('US-506: 400 for a phone off the pattern, locale fr or null, fullName over 255, null or empty, email or an unknown field', async () => {
    const customer = await accounts.create('CUSTOMER');
    const before = (await me(customer).expect(200)).body as Record<string, unknown>;

    for (const body of [
      { phone: 'abc' },
      { interfaceLocale: 'fr' },
      { emailLocale: 'fr' },
      { fullName: 'x'.repeat(256) },
      { fullName: null },
      { fullName: '' },
      { interfaceLocale: null },
      { emailLocale: null },
      { email: `other${EMAIL_DOMAIN}` },
      { nickname: 'B' },
    ]) {
      await patch(customer, body).expect(400);
    }
    expect((await me(customer).expect(200)).body).toEqual(before);
  });

  it('is 401 without a token; Staff and Admin edit their own name (internal accounts: me-account.e2e-spec.ts)', async () => {
    await request(server()).patch('/api/v1/me').send({ fullName: 'X' }).expect(401);
    await patch(staff, { fullName: 'X' }).expect(200);
    await patch(admin, { fullName: 'X' }).expect(200);
  });
});
