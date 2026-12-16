import { INestApplication } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { randomUUID } from 'node:crypto';
import request from 'supertest';
import { PrismaService } from '#src/infrastructure/database/prisma.service.js';
import { AuthService } from '#src/modules/auth/services/auth.service.js';
import { PasswordService } from '#src/modules/auth/services/password/password.service.js';
import { CLIENT_SURFACE_HEADER, surfaceFor } from '../support/client-surface.js';
import { createTestApp } from '../support/create-test-app.js';
import { customerAccountE2e, VALID_PASSWORD } from '../support/customer-account-e2e.js';
import { FakeGoogleIdentityVerifier } from '../support/fake-google-identity-verifier.js';
import { MailSink } from '../support/mail-sink.js';

/** Khoá/mở khoá Khách hàng chạy song song với đăng nhập, làm mới phiên và chính nó (AC04, AC05, AC07; Ticket 101). */
describe('Customer account — races (e2e)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let passwordService: PasswordService;
  let auth: AuthService;
  let policyVersion: string;
  const google = new FakeGoogleIdentityVerifier();
  let admin: { id: string; email: string; token: string };
  const { server, disableAs, enableAs, auditRows, userOf, meWith, refreshWith, refreshCookieOf, newUser, userWithToken, activeWithSession, cleanup } =
    customerAccountE2e(() => ({ app, prisma, passwordService }), '@customer-race.e2e-test.local');

  beforeAll(async () => {
    const created = await createTestApp({ mailSender: new MailSink(), googleIdentityVerifier: google });
    app = created.app;
    prisma = created.moduleFixture.get(PrismaService);
    passwordService = created.moduleFixture.get(PasswordService);
    auth = created.moduleFixture.get(AuthService);
    policyVersion = created.moduleFixture.get(ConfigService).getOrThrow<string>('PRIVACY_POLICY_VERSION');
    admin = await userWithToken('ADMIN');
  });

  afterAll(async () => {
    await cleanup();
    await app.close();
  });

  const loginCustomer = (email: string) =>
    request(server()).post('/api/v1/auth/login').set(CLIENT_SURFACE_HEADER, surfaceFor('CUSTOMER')).send({ email, password: VALID_PASSWORD });

  /** Chờ kích hoạt, chưa có mật khẩu, kèm bằng chứng đồng ý để Google kích hoạt được. */
  async function pendingWithConsent(suffix: string) {
    const user = await newUser('CUSTOMER', { suffix, status: 'PENDING', passwordHash: null });
    await prisma.consent.create({
      data: { userId: user.id, purpose: 'DATA_PROCESSING', granted: true, policyVersion, channel: 'SIGNUP' },
    });
    return user;
  }

  async function expectNoValidSession(res: request.Response, otherStatus: number) {
    if (res.status === 200) {
      await meWith(res.body.accessToken as string).expect(401);
      await refreshWith(refreshCookieOf(res)).expect(401);
    } else {
      expect(res.status).toBe(otherStatus);
    }
  }

  it('BR-AUTH-06: disabling while the activation link is used leaves no valid session [TC-CUST-017]', async () => {
    const target = await newUser('CUSTOMER', { suffix: 'race-link', status: 'PENDING', passwordHash: null });
    const link = new URL(await auth.issueSetPasswordLink(target.id, 'ACTIVATION')).searchParams.get('token')!;

    const [activated] = await Promise.all([
      request(server()).post('/api/v1/auth/set-password').send({ token: link, password: VALID_PASSWORD, consent: true }),
      disableAs(admin.token, target.id).send({ reason: 'x' }).expect(200),
    ]);

    expect((await userOf(target.id)).status).toBe('DISABLED');
    await expectNoValidSession(activated, 400);
    await loginCustomer(target.email).expect(401);
  });

  it('BR-AUTH-06: disabling while Google activates the account leaves no valid session [TC-CUST-018]', async () => {
    const target = await pendingWithConsent('race-google');
    const idToken = google.register({ subject: `sub-${randomUUID()}`, email: target.email, emailVerified: true, name: 'A' });

    const [signedIn] = await Promise.all([
      request(server()).post('/api/v1/auth/google').set(CLIENT_SURFACE_HEADER, surfaceFor('CUSTOMER')).send({ idToken, consent: true }),
      disableAs(admin.token, target.id).send({ reason: 'x' }).expect(200),
    ]);

    expect((await userOf(target.id)).status).toBe('DISABLED');
    await expectNoValidSession(signedIn, 401);
  });

  it('BR-AUTH-06: disabling while the session refreshes leaves no valid session [TC-CUST-019]', async () => {
    const session = await activeWithSession('race-refresh');

    const [refreshed] = await Promise.all([refreshWith(session.refreshCookie), disableAs(admin.token, session.id).send({ reason: 'x' }).expect(200)]);

    await expectNoValidSession(refreshed, 401);
    await meWith(session.accessToken).expect(401);
  });

  it('TC-CUST-021 (AC04): two disables at once give one 200 and one 409, one Lần khoá and one audit', async () => {
    const target = await newUser('CUSTOMER', { suffix: 'race-dis-dis' });

    const results = await Promise.all([
      disableAs(admin.token, target.id).send({ reason: 'a' }),
      disableAs(admin.token, target.id).send({ reason: 'b' }),
    ]);

    expect(results.map((res) => res.status).sort()).toEqual([200, 409]);
    expect((await userOf(target.id)).status).toBe('DISABLED');
    expect(await prisma.accountDisablement.count({ where: { userId: target.id } })).toBe(1);
    expect(await auditRows(target.id, 'customer.disable')).toHaveLength(1);
  });

  it('TC-CUST-022 (AC05): two enables at once give one 200 and one 409 and one audit', async () => {
    const target = await newUser('CUSTOMER', { suffix: 'race-en-en' });
    await disableAs(admin.token, target.id).send({ reason: 'x' }).expect(200);

    const results = await Promise.all([enableAs(admin.token, target.id), enableAs(admin.token, target.id)]);

    expect(results.map((res) => res.status).sort()).toEqual([200, 409]);
    expect((await userOf(target.id)).status).toBe('ACTIVE');
    expect(await auditRows(target.id, 'customer.enable')).toHaveLength(1);
  });
});
