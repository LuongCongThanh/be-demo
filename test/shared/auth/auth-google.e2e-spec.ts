import { randomUUID } from 'node:crypto';
import { INestApplication } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { PrismaService } from '#src/infrastructure/database/prisma.service.js';
import { PasswordService } from '#src/modules/auth/services/password/password.service.js';
import { createTestApp } from '../../support/create-test-app.js';
import { createTestUser } from '../../support/create-test-user.js';
import { FakeGoogleIdentityVerifier } from '../../support/fake-google-identity-verifier.js';
import { TEST_PASSWORD, TestAccounts } from '../../support/test-accounts.js';
import { CLIENT_SURFACE_HEADER } from '../../support/client-surface.js';

const EMAIL_DOMAIN = '@auth-google.e2e-test.local';

describe('Auth — Google login (e2e)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let passwords: PasswordService;
  let accounts: TestAccounts;
  let policyVersion: string;
  const google = new FakeGoogleIdentityVerifier();

  beforeAll(async () => {
    const created = await createTestApp({ googleIdentityVerifier: google });
    app = created.app;
    prisma = created.moduleFixture.get(PrismaService);
    passwords = created.moduleFixture.get(PasswordService);
    accounts = new TestAccounts(app, created.moduleFixture, EMAIL_DOMAIN);
    policyVersion = created.moduleFixture.get(ConfigService).getOrThrow<string>('PRIVACY_POLICY_VERSION');
  });

  afterAll(async () => {
    // Bằng chứng đồng ý giữ khoá ngoại `Restrict` tới user.
    await prisma.consent.deleteMany({ where: { user: { email: { endsWith: EMAIL_DOMAIN } } } });
    await accounts.cleanup();
    await app.close();
  });

  const server = () => app.getHttpServer();
  const email = (tag: string) => `${tag}-${randomUUID().slice(0, 8)}${EMAIL_DOMAIN}`;
  const login = (idToken: unknown, surface = 'storefront', extra: Record<string, unknown> = {}) =>
    request(server())
      .post('/api/v1/auth/google')
      .set(CLIENT_SURFACE_HEADER, surface)
      .send({ idToken, ...extra });
  const loginWithConsent = (idToken: string, extra: Record<string, unknown> = {}) => login(idToken, 'storefront', { consent: true, ...extra });
  const consentsOf = (userId: string) => prisma.consent.findMany({ where: { userId } });
  /** A verified Google identity for a new subject. */
  const identity = (address: string, extra: Record<string, unknown> = {}) =>
    google.register({
      subject: `sub-${randomUUID()}`,
      email: address,
      emailVerified: true,
      name: 'Google User',
      ...extra,
    });

  async function localUser(options: { role?: 'CUSTOMER' | 'STAFF' | 'ADMIN'; status?: 'ACTIVE' | 'DISABLED' | 'PENDING'; verified?: boolean }) {
    return createTestUser(prisma, {
      emailDomain: EMAIL_DOMAIN,
      emailSuffix: 'local-',
      passwordHash: options.status === 'PENDING' ? null : await passwords.hash(TEST_PASSWORD),
      role: options.role ?? 'CUSTOMER',
      status: options.status ?? 'ACTIVE',
      emailVerifiedAt: options.verified === false ? null : new Date(),
    });
  }

  it('rejects a policyVersion in the body with 400 and creates nothing (ADR 0030)', async () => {
    const address = email('policy-version');
    const token = google.register({ subject: `sub-${randomUUID()}`, email: address, emailVerified: true, name: 'Lan' });

    await loginWithConsent(token, { policyVersion }).expect(400);

    expect(await prisma.user.count({ where: { email: address } })).toBe(0);
  });

  it('US-502: a new identity without consent is 400 consent_required and creates nothing; with consent it creates a verified Customer', async () => {
    const address = email('new');
    const subject = `sub-${randomUUID()}`;
    const token = google.register({ subject, email: address, emailVerified: true, name: 'Lan' });

    const refused = await login(token).expect(400);
    expect(refused.body).toMatchObject({ code: 'consent_required' });
    expect(refused.headers['set-cookie']).toBeUndefined();
    expect(await prisma.user.count({ where: { email: address } })).toBe(0);

    const first = await loginWithConsent(token, { locale: 'en' }).expect(200);
    expect(first.body.accessToken).toEqual(expect.any(String));
    expect(first.body.user).toMatchObject({ email: address, role: 'CUSTOMER', emailVerified: true });
    expect(String(first.headers['set-cookie'])).toContain('refresh_token=');
    const user = await prisma.user.findUniqueOrThrow({ where: { email: address } });
    expect(user).toMatchObject({
      googleSubject: subject,
      status: 'ACTIVE',
      passwordHash: null,
      phone: null,
      interfaceLocale: 'en',
      emailLocale: 'en',
    });
    expect(user.emailVerifiedAt).not.toBeNull();
    expect(await consentsOf(user.id)).toEqual([
      expect.objectContaining({ purpose: 'DATA_PROCESSING', granted: true, policyVersion, channel: 'SIGNUP' }),
    ]);

    // Đăng nhập lại không hỏi đồng ý và không ghi thêm bằng chứng.
    const second = await login(token).expect(200);
    expect(await consentsOf(user.id)).toHaveLength(1);
    expect(second.body.user.id).toBe(user.id);
    expect(await prisma.user.count({ where: { email: address } })).toBe(1);
  });

  it('US-502: links a verified password account with the same email; password login keeps working', async () => {
    const local = await localUser({});
    const subject = `sub-${randomUUID()}`;
    const token = google.register({ subject, email: local.email, emailVerified: true });

    const res = await login(token).expect(200);

    expect(res.body.user.id).toBe(local.id);
    expect((await prisma.user.findUniqueOrThrow({ where: { id: local.id } })).googleSubject).toBe(subject);
    await expect(accounts.login(local.email)).resolves.toEqual(expect.any(String));
  });

  it('an account linked to another subject is 401', async () => {
    const local = await localUser({});
    await login(google.register({ subject: `sub-${randomUUID()}`, email: local.email, emailVerified: true })).expect(200);

    await login(google.register({ subject: `sub-${randomUUID()}`, email: local.email, emailVerified: true })).expect(401);
  });

  it('an unverified Google email or an invalid token is 401; a missing or empty idToken is 400', async () => {
    // Lỗi Google đứng trước câu hỏi đồng ý: không có `code`.
    expect((await login(identity(email('unverified'), { emailVerified: false })).expect(401)).body).not.toHaveProperty('code');
    expect((await login('unknown-token').expect(401)).body).not.toHaveProperty('code');
    await request(server()).post('/api/v1/auth/google').set(CLIENT_SURFACE_HEADER, 'storefront').send({}).expect(400);
    await login('').expect(400);
  });

  it('US-502: a Staff or Admin email, a DISABLED Customer and an unverified local account are 401 without a code', async () => {
    for (const user of [
      await localUser({ role: 'STAFF' }),
      await localUser({ role: 'ADMIN' }),
      await localUser({ status: 'DISABLED' }),
      await localUser({ verified: false }),
    ]) {
      const res = await login(google.register({ subject: `sub-${randomUUID()}`, email: user.email, emailVerified: true })).expect(401);
      expect(res.body).not.toHaveProperty('code');
      expect((await prisma.user.findUniqueOrThrow({ where: { id: user.id } })).googleSubject).toBeNull();
    }
  });

  it('the backoffice surface is 401 before the idToken is verified, and creates no account (US-1202 AC3)', async () => {
    google.clientIds.length = 0;
    const address = email('backoffice');

    const res = await login(identity(address), 'backoffice').expect(401);

    expect(res.body).not.toHaveProperty('code');
    expect(res.headers['set-cookie']).toBeUndefined();
    expect(google.clientIds).toEqual([]);
    expect(await prisma.user.count({ where: { email: address } })).toBe(0);
  });

  it('a missing or unknown X-Client-Surface header is 400', async () => {
    const token = identity(email('no-surface'));

    await request(server()).post('/api/v1/auth/google').send({ idToken: token }).expect(400);
    await login(token, 'admin').expect(400);
  });

  describe('the marketing email choice (CMP-03, US-502 AC2-3)', () => {
    const marketingOf = (userId: string) => prisma.consent.findMany({ where: { userId, purpose: 'MARKETING_EMAIL' }, orderBy: { createdAt: 'asc' } });

    it('CMP-03, US-509 AC1: a new Google account with marketingConsent=false stores one SIGNUP refusal with the configured version [TC-MKT-003]', async () => {
      const address = email('mkt-new');

      await loginWithConsent(identity(address), { marketingConsent: false }).expect(200);

      const user = await prisma.user.findUniqueOrThrow({ where: { email: address } });
      expect(await marketingOf(user.id)).toEqual([expect.objectContaining({ granted: false, policyVersion, channel: 'SIGNUP' })]);
    });

    it('CMP-03, US-509 AC1: an existing account without a choice stores it on Google login; an earlier choice is kept [TC-MKT-004]', async () => {
      const local = await localUser({});
      const token = identity(local.email);

      await login(token).expect(200);
      expect(await marketingOf(local.id)).toEqual([]);

      await login(token, 'storefront', { marketingConsent: true }).expect(200);
      await login(token, 'storefront', { marketingConsent: false }).expect(200);

      expect(await marketingOf(local.id)).toEqual([expect.objectContaining({ granted: true, policyVersion, channel: 'ACCOUNT' })]);
    });

    it.each([
      ['a null', null],
      ['a non-boolean', 'yes'],
    ])('CMP-03, US-509 AC1: %s marketingConsent is 400 and creates no account or consent', async (_label, marketingConsent) => {
      const address = email('mkt-invalid');

      await loginWithConsent(identity(address), { marketingConsent }).expect(400);

      expect(await prisma.user.count({ where: { email: address } })).toBe(0);
    });
  });

  it('passes the configured client id to the verifier, and the access token works on GET /me', async () => {
    google.clientIds.length = 0;
    const res = await loginWithConsent(identity(email('me'))).expect(200);

    expect(google.clientIds).toEqual(['e2e-google-client-id']);
    const me = await request(server())
      .get('/api/v1/me')
      .set('Authorization', `Bearer ${res.body.accessToken as string}`)
      .expect(200);
    expect(me.body.id).toBe(res.body.user.id);
  });
});
