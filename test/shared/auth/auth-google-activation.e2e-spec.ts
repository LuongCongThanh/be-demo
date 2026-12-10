import { randomUUID } from 'node:crypto';
import { INestApplication } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { PrismaService } from '#src/infrastructure/database/prisma.service.js';
import { AuthService } from '#src/modules/auth/services/auth.service.js';
import { createTestApp } from '../../support/create-test-app.js';
import { createTestUser } from '../../support/create-test-user.js';
import { FakeGoogleIdentityVerifier } from '../../support/fake-google-identity-verifier.js';
import { CLIENT_SURFACE_HEADER } from '../../support/client-surface.js';

const EMAIL_DOMAIN = '@auth-google-activation.e2e-test.local';
const NEW_PASSWORD = 'NewAbcde@123456789';

/** Google kích hoạt Khách hàng Chờ kích hoạt và bổ sung đồng ý còn thiếu (US-502 AC3, ADR 0026, Ticket 98). */
describe('Auth — Google login activates a pending Customer (e2e)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let auth: AuthService;
  let policyVersion: string;
  const google = new FakeGoogleIdentityVerifier();

  beforeAll(async () => {
    const created = await createTestApp({ googleIdentityVerifier: google });
    app = created.app;
    prisma = created.moduleFixture.get(PrismaService);
    auth = created.moduleFixture.get(AuthService);
    policyVersion = created.moduleFixture.get(ConfigService).getOrThrow<string>('PRIVACY_POLICY_VERSION');
  });

  afterAll(async () => {
    await prisma.consent.deleteMany({ where: { user: { email: { endsWith: EMAIL_DOMAIN } } } });
    await prisma.user.deleteMany({ where: { email: { endsWith: EMAIL_DOMAIN } } });
    await app.close();
  });

  const server = () => app.getHttpServer();
  const tokenFor = (address: string, subject = `sub-${randomUUID()}`) => google.register({ subject, email: address, emailVerified: true });
  const login = (idToken: string, extra: Record<string, unknown> = {}) =>
    request(server())
      .post('/api/v1/auth/google')
      .set(CLIENT_SURFACE_HEADER, 'storefront')
      .send({ idToken, ...extra });
  const loginWithConsent = (idToken: string) => login(idToken, { consent: true, policyVersion });
  const setPassword = (token: string, extra: Record<string, unknown> = {}) =>
    request(server())
      .post('/api/v1/auth/set-password')
      .send({ token, password: NEW_PASSWORD, ...extra });
  const consentsOf = (userId: string) => prisma.consent.findMany({ where: { userId } });
  const userOf = (id: string) => prisma.user.findUniqueOrThrow({ where: { id } });

  async function pendingCustomer(options: { withConsent?: boolean } = {}) {
    const user = await createTestUser(prisma, {
      emailDomain: EMAIL_DOMAIN,
      emailSuffix: 'pending-',
      passwordHash: null,
      status: 'PENDING',
      emailVerifiedAt: null,
    });
    if (options.withConsent) {
      await prisma.consent.create({ data: { userId: user.id, purpose: 'DATA_PROCESSING', granted: true, policyVersion, channel: 'SIGNUP' } });
    }
    return user;
  }

  async function activationToken(userId: string): Promise<string> {
    return new URL(await auth.issueSetPasswordLink(userId, 'ACTIVATION')).searchParams.get('token')!;
  }

  it('BR-AUTH-11: with consent evidence: activates, links Google, verifies the email, and the old activation link stops working', async () => {
    const user = await pendingCustomer({ withConsent: true });
    const link = await activationToken(user.id);
    const subject = `sub-${randomUUID()}`;

    const res = await login(tokenFor(user.email, subject)).expect(200);

    expect(res.body.user).toMatchObject({ id: user.id, emailVerified: true });
    expect(await userOf(user.id)).toMatchObject({ status: 'ACTIVE', googleSubject: subject, passwordHash: null });
    expect((await userOf(user.id)).emailVerifiedAt).not.toBeNull();
    expect(await consentsOf(user.id)).toHaveLength(1);
    const reuse = await setPassword(link).expect(400);
    expect(reuse.body).toMatchObject({ code: 'invalid_link' });
    expect((await userOf(user.id)).passwordHash).toBeNull();
  });

  // Ticket 104 leaves unverified Customers that were already linked to Google as PENDING with the same subject.
  it('BR-AUTH-11: a converted PENDING Customer already linked to the same Google subject must consent before activation', async () => {
    const user = await pendingCustomer();
    const subject = `sub-${randomUUID()}`;
    await prisma.user.update({ where: { id: user.id }, data: { googleSubject: subject } });

    const refused = await login(tokenFor(user.email, subject)).expect(400);
    expect(refused.body).toMatchObject({ code: 'consent_required' });
    expect(await userOf(user.id)).toMatchObject({ status: 'PENDING', emailVerifiedAt: null });
    expect(await consentsOf(user.id)).toHaveLength(0);

    await loginWithConsent(tokenFor(user.email, subject)).expect(200);
    expect(await userOf(user.id)).toMatchObject({ status: 'ACTIVE', googleSubject: subject, passwordHash: null });
    expect(await consentsOf(user.id)).toEqual([expect.objectContaining({ channel: 'ACCOUNT', granted: true, policyVersion })]);
  });

  it.each([
    ['no consent', {}],
    ['consent=false', { consent: false, policyVersion: 'x' }],
    ['a policy version that is not accepted', { consent: true, policyVersion: 'not-the-current-version' }],
  ])(
    'BR-AUTH-11: without consent evidence, %s is 400 consent_required with no mutation; a retry with consent records ACCOUNT consent',
    async (_label, extra) => {
      const user = await pendingCustomer();
      const link = await activationToken(user.id);
      const idToken = tokenFor(user.email);

      const refused = await login(idToken, extra).expect(400);

      expect(refused.body).toMatchObject({ code: 'consent_required' });
      expect(refused.headers['set-cookie']).toBeUndefined();
      expect(await userOf(user.id)).toMatchObject({ status: 'PENDING', googleSubject: null, emailVerifiedAt: null });
      expect(await consentsOf(user.id)).toEqual([]);
      expect(await prisma.authEmailToken.count({ where: { userId: user.id, revokedAt: null, usedAt: null } })).toBe(1);
      expect(await prisma.refreshToken.count({ where: { userId: user.id } })).toBe(0);

      await loginWithConsent(idToken).expect(200);
      expect((await userOf(user.id)).status).toBe('ACTIVE');
      expect(await consentsOf(user.id)).toEqual([
        expect.objectContaining({ purpose: 'DATA_PROCESSING', granted: true, policyVersion, channel: 'ACCOUNT' }),
      ]);
      expect((await setPassword(link).expect(400)).body).toMatchObject({ code: 'invalid_link' });
    },
  );

  it('a pending account linked to another subject is 401 without a code, even with consent', async () => {
    const user = await pendingCustomer({ withConsent: true });
    await prisma.user.update({ where: { id: user.id }, data: { googleSubject: `sub-${randomUUID()}` } });

    const res = await loginWithConsent(tokenFor(user.email)).expect(401);

    expect(res.body).not.toHaveProperty('code');
    expect((await userOf(user.id)).status).toBe('PENDING');
  });

  it('two concurrent Google logins for a new email create one account and one consent', async () => {
    const address = `race-${randomUUID().slice(0, 8)}${EMAIL_DOMAIN}`;
    const idToken = tokenFor(address);

    const results = await Promise.all([loginWithConsent(idToken), loginWithConsent(idToken)]);

    expect(results.map((r) => r.status)).toEqual([200, 200]);
    expect(results[0].body.user.id).toBe(results[1].body.user.id);
    expect(await prisma.user.count({ where: { email: address } })).toBe(1);
    expect(await consentsOf(results[0].body.user.id as string)).toHaveLength(1);
  });

  it('Google activation racing the activation link activates once; the link cannot be used afterwards', async () => {
    const user = await pendingCustomer();
    const link = await activationToken(user.id);

    const [byGoogle, byLink] = await Promise.all([loginWithConsent(tokenFor(user.email)), setPassword(link, { consent: true, policyVersion })]);

    expect(byGoogle.status).toBe(200);
    expect([200, 400]).toContain(byLink.status);
    // Thắng trước thì một lần kích hoạt ghi một bằng chứng; Google sau đó chỉ liên kết Tài khoản đã Hoạt động.
    expect(await consentsOf(user.id)).toHaveLength(1);
    const after = await userOf(user.id);
    expect(after.status).toBe('ACTIVE');
    expect(after.passwordHash !== null).toBe(byLink.status === 200);
    expect((await setPassword(link, { consent: true, policyVersion }).expect(400)).body).toMatchObject({ code: 'invalid_link' });
  });

  it('an account disabled while Google waits for the row lock gets no session', async () => {
    const user = await pendingCustomer({ withConsent: true });
    const idToken = tokenFor(user.email);
    let locked!: () => void;
    const lockTaken = new Promise<void>((resolve) => (locked = resolve));

    const disabling = prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM users WHERE id = ${user.id}::uuid FOR UPDATE`;
      locked();
      await new Promise((resolve) => setTimeout(resolve, 300));
      await tx.user.update({ where: { id: user.id }, data: { status: 'DISABLED', sessionVersion: { increment: 1 } } });
    });
    await lockTaken;
    const res = await login(idToken);
    await disabling;

    expect(res.status).toBe(401);
    expect(res.body).not.toHaveProperty('code');
    expect(await userOf(user.id)).toMatchObject({ status: 'DISABLED', googleSubject: null });
    expect(await prisma.refreshToken.count({ where: { userId: user.id } })).toBe(0);
  });
});
