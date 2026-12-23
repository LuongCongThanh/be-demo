import { INestApplication } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import request from 'supertest';
import { PrismaService } from '#src/infrastructure/database/prisma.service.js';
import { AuthService, type EmailTokenType } from '#src/modules/auth/services/auth.service.js';
import { PasswordService } from '#src/modules/auth/services/password/password.service.js';
import { SessionIssuerService } from '#src/modules/auth/services/login/session-issuer.service.js';
import { createTestUser, type CreateTestUserOptions } from '../../support/create-test-user.js';
import { CLIENT_SURFACE_HEADER, surfaceFor } from '../../support/client-surface.js';
import { createTestApp } from '../../support/create-test-app.js';

const TEST_EMAIL_DOMAIN = '@auth-set-password.e2e-test.local';
const OLD_PASSWORD = 'Abcde@123456789';
const NEW_PASSWORD = 'NewAbcde@123456789';

function refreshCookieOf(res: request.Response): string {
  const cookies = ([] as string[]).concat(res.headers['set-cookie'] ?? []);
  const cookie = cookies.find((c) => c.startsWith('refresh_token='));
  if (!cookie) throw new Error('response has no refresh_token cookie');
  return cookie.split(';')[0];
}

function expectInvalidLink(res: request.Response) {
  expect(res.status).toBe(400);
  expect(res.body).toMatchObject({ statusCode: 400, code: 'invalid_link' });
}

describe('Auth — POST /auth/set-password (e2e)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let auth: AuthService;
  let passwords: PasswordService;
  let issuer: SessionIssuerService;
  let policyVersion: string;

  beforeAll(async () => {
    const created = await createTestApp();
    app = created.app;
    prisma = created.moduleFixture.get(PrismaService);
    auth = created.moduleFixture.get(AuthService);
    passwords = created.moduleFixture.get(PasswordService);
    issuer = created.moduleFixture.get(SessionIssuerService);
    policyVersion = created.moduleFixture.get(ConfigService).getOrThrow<string>('PRIVACY_POLICY_VERSION');
  });

  afterAll(async () => {
    await app.close();
  });

  beforeEach(async () => {
    vi.restoreAllMocks();
    await prisma.consent.deleteMany({ where: { user: { email: { endsWith: TEST_EMAIL_DOMAIN } } } });
    await prisma.user.deleteMany({ where: { email: { endsWith: TEST_EMAIL_DOMAIN } } });
  });

  async function activeCustomer(overrides: Partial<CreateTestUserOptions> = {}) {
    return createTestUser(prisma, {
      emailDomain: TEST_EMAIL_DOMAIN,
      emailSuffix: 'active',
      passwordHash: await passwords.hash(OLD_PASSWORD),
      emailVerifiedAt: new Date(),
      ...overrides,
    });
  }

  function pendingCustomer() {
    return createTestUser(prisma, {
      emailDomain: TEST_EMAIL_DOMAIN,
      emailSuffix: 'pending',
      passwordHash: null,
      status: 'PENDING',
      emailVerifiedAt: null,
    });
  }

  async function issue(userId: string, type: EmailTokenType = 'PASSWORD_RESET'): Promise<string> {
    const link = await auth.issueSetPasswordLink(userId, type);
    return new URL(link).searchParams.get('token')!;
  }

  function setPassword(token: string, password = NEW_PASSWORD, extra: Record<string, unknown> = {}) {
    return request(app.getHttpServer())
      .post('/api/v1/auth/set-password')
      .send({ token, password, ...extra });
  }

  function withConsent(token: string) {
    return setPassword(token, NEW_PASSWORD, { consent: true });
  }

  function consentsOf(userId: string) {
    return prisma.consent.findMany({ where: { userId } });
  }

  function login(email: string, password: string) {
    return request(app.getHttpServer()).post('/api/v1/auth/login').set(CLIENT_SURFACE_HEADER, surfaceFor('CUSTOMER')).send({ email, password });
  }

  function me(accessToken: string) {
    return request(app.getHttpServer()).get('/api/v1/me').set('Authorization', `Bearer ${accessToken}`);
  }

  function refresh(cookie: string) {
    return request(app.getHttpServer()).post('/api/v1/auth/refresh').set('Cookie', [cookie]);
  }

  it('resets the password: old access and refresh tokens stop working, the new session and password work', async () => {
    const user = await activeCustomer();
    const oldSession = await login(user.email, OLD_PASSWORD).expect(200);
    const token = await issue(user.id);

    const res = await setPassword(token).expect(200);

    expect(res.body.user).toMatchObject({ id: user.id, email: user.email });
    await me(oldSession.body.accessToken).expect(401);
    await me(res.body.accessToken).expect(200);
    await refresh(refreshCookieOf(res)).expect(200);
    // Refresh token cũ đã bị thu hồi; gửi lại nó là reuse (quyết định #3) nên thu hồi luôn mọi phiên, kể cả phiên mới.
    await refresh(refreshCookieOf(oldSession)).expect(401);
    await login(user.email, NEW_PASSWORD).expect(200);
    await login(user.email, OLD_PASSWORD).expect(401);
  });

  it('rejects a policyVersion in the body with 400 and leaves the link unused (ADR 0030)', async () => {
    const user = await pendingCustomer();
    const token = await issue(user.id, 'ACTIVATION');

    await setPassword(token, NEW_PASSWORD, { consent: true, policyVersion }).expect(400);

    expect((await prisma.user.findUniqueOrThrow({ where: { id: user.id } })).status).toBe('PENDING');
    await withConsent(token).expect(200);
  });

  it('BR-AUTH-02: activates a PENDING Customer with consent: ACTIVE, verified email, signed in, ACCOUNT consent with the configured policy version', async () => {
    const user = await pendingCustomer();
    const token = await issue(user.id, 'ACTIVATION');

    const res = await withConsent(token).expect(200);

    const stored = await prisma.user.findUniqueOrThrow({ where: { id: user.id } });
    expect(stored.status).toBe('ACTIVE');
    expect(stored.emailVerifiedAt).toBeInstanceOf(Date);
    await me(res.body.accessToken).expect(200);
    await login(user.email, NEW_PASSWORD).expect(200);
    expect(await consentsOf(user.id)).toEqual([
      expect.objectContaining({ purpose: 'DATA_PROCESSING', granted: true, policyVersion, channel: 'ACCOUNT' }),
    ]);
  });

  it.each([
    ['no consent', {}],
    ['consent=false', { consent: false }],
  ])(
    'BR-AUTH-11: without consent evidence, %s gives 400 consent_required and leaves everything unchanged; a retry with consent works',
    async (_label, extra) => {
      const user = await pendingCustomer();
      const token = await issue(user.id, 'ACTIVATION');

      const res = await setPassword(token, NEW_PASSWORD, extra);

      expect(res.status).toBe(400);
      expect(res.body).toMatchObject({ code: 'consent_required' });
      expect(res.headers['set-cookie']).toBeUndefined();
      expect((await prisma.user.findUniqueOrThrow({ where: { id: user.id } })).status).toBe('PENDING');
      expect((await prisma.authEmailToken.findFirstOrThrow({ where: { userId: user.id } })).usedAt).toBeNull();
      expect(await consentsOf(user.id)).toEqual([]);
      expect(await prisma.refreshToken.count({ where: { userId: user.id } })).toBe(0);
      await withConsent(token).expect(200);
    },
  );

  it('activates without consent fields when the account already has consent evidence, and records nothing new', async () => {
    const user = await pendingCustomer();
    await prisma.consent.create({
      data: { userId: user.id, purpose: 'DATA_PROCESSING', granted: true, policyVersion: 'older-version', channel: 'SIGNUP' },
    });
    const token = await issue(user.id, 'ACTIVATION');

    await setPassword(token).expect(200);

    expect(await consentsOf(user.id)).toHaveLength(1);
  });

  it('asks again when the latest data-processing decision is a withdrawal', async () => {
    const user = await pendingCustomer();
    await prisma.consent.create({
      data: {
        userId: user.id,
        purpose: 'DATA_PROCESSING',
        granted: true,
        policyVersion,
        channel: 'SIGNUP',
        createdAt: new Date(Date.now() - 60_000),
      },
    });
    await prisma.consent.create({ data: { userId: user.id, purpose: 'DATA_PROCESSING', granted: false, policyVersion, channel: 'ACCOUNT' } });
    const token = await issue(user.id, 'ACTIVATION');

    expect((await setPassword(token)).body.code).toBe('consent_required');
  });

  it('BR-AUTH-02: checks the link before consent: a used activation link is invalid_link even without consent', async () => {
    const user = await pendingCustomer();
    const token = await issue(user.id, 'ACTIVATION');
    await withConsent(token).expect(200);

    expectInvalidLink(await setPassword(token));
    expectInvalidLink(await setPassword('f'.repeat(64)));
  });

  it('two concurrent activations with consent create one consent and one session', async () => {
    const user = await pendingCustomer();
    const token = await issue(user.id, 'ACTIVATION');

    const results = await Promise.all([withConsent(token), withConsent(token)]);

    expect(results.map((r) => r.status).sort((a, b) => a - b)).toEqual([200, 400]);
    expect(await consentsOf(user.id)).toHaveLength(1);
    expect(await prisma.refreshToken.count({ where: { userId: user.id } })).toBe(1);
  });

  it('a failed activation leaves no consent, no session and an unused link', async () => {
    const user = await pendingCustomer();
    const token = await issue(user.id, 'ACTIVATION');
    vi.spyOn(issuer, 'issueLogin').mockRejectedValueOnce(new Error('boom'));

    await withConsent(token).expect(500);

    expect(await consentsOf(user.id)).toEqual([]);
    expect(await prisma.refreshToken.count({ where: { userId: user.id } })).toBe(0);
    expect((await prisma.user.findUniqueOrThrow({ where: { id: user.id } })).status).toBe('PENDING');
    await withConsent(token).expect(200);
  });

  it('BR-AUTH-04: accepts a link only once', async () => {
    const user = await activeCustomer();
    const token = await issue(user.id);

    await setPassword(token).expect(200);

    expectInvalidLink(await setPassword(token, 'Another@123456789'));
    await login(user.email, NEW_PASSWORD).expect(200);
  });

  it('BR-AUTH-04: keeps only the latest link valid when a new one is issued', async () => {
    const user = await activeCustomer();
    const first = await issue(user.id);
    const second = await issue(user.id);

    expectInvalidLink(await setPassword(first));
    await setPassword(second).expect(200);
  });

  it('rejects a link past its expiry with invalid_link', async () => {
    const user = await activeCustomer();
    const token = await issue(user.id);
    await prisma.authEmailToken.updateMany({ where: { userId: user.id }, data: { expiresAt: new Date(Date.now() - 1) } });

    expectInvalidLink(await setPassword(token));
  });

  it('rejects an unknown token, and a link whose type does not fit the account, with invalid_link', async () => {
    // Issuing re-checks the type under the lock, so the account becomes ACTIVE only after its activation link exists.
    const user = await activeCustomer();
    await prisma.user.update({ where: { id: user.id }, data: { status: 'PENDING' } });
    const activation = await issue(user.id, 'ACTIVATION');
    await prisma.user.update({ where: { id: user.id }, data: { status: 'ACTIVE' } });

    expectInvalidLink(await setPassword('f'.repeat(64)));
    expectInvalidLink(await setPassword(activation));
  });

  it('rejects a reset link on a DISABLED account with invalid_link and leaves it unused', async () => {
    const user = await activeCustomer();
    const token = await issue(user.id);
    await prisma.user.update({ where: { id: user.id }, data: { status: 'DISABLED' } });

    expectInvalidLink(await setPassword(token));
    expect((await prisma.authEmailToken.findFirstOrThrow({ where: { userId: user.id } })).usedAt).toBeNull();
  });

  it('lets only one of two concurrent uses of the same link change the password and sign in', async () => {
    const user = await activeCustomer();
    const token = await issue(user.id);

    const results = await Promise.all([setPassword(token), setPassword(token, 'Second@123456789')]);

    expect(results.map((r) => r.status).sort((a, b) => a - b)).toEqual([200, 400]);
    expect(results.find((r) => r.status === 400)!.body.code).toBe('invalid_link');
    const sessions = await prisma.refreshToken.count({ where: { userId: user.id, revokedAt: null } });
    expect(sessions).toBe(1);
  });

  it('leaves exactly one usable link when two are issued concurrently', async () => {
    const user = await activeCustomer();

    const tokens = await Promise.all([issue(user.id), issue(user.id)]);

    expect(await prisma.authEmailToken.count({ where: { userId: user.id, usedAt: null, revokedAt: null } })).toBe(1);
    const results = await Promise.all(tokens.map((t) => setPassword(t)));
    expect(results.map((r) => r.status).sort((a, b) => a - b)).toEqual([200, 400]);
  });

  it('does not burn the link nor leave a session when the transaction fails', async () => {
    const user = await activeCustomer();
    const token = await issue(user.id);
    vi.spyOn(issuer, 'issueLogin').mockRejectedValueOnce(new Error('boom'));

    await setPassword(token).expect(500);

    expect((await prisma.authEmailToken.findFirstOrThrow({ where: { userId: user.id } })).usedAt).toBeNull();
    expect(await prisma.refreshToken.count({ where: { userId: user.id } })).toBe(0);
    await login(user.email, OLD_PASSWORD).expect(200);
    await setPassword(token).expect(200);
  });

  it('rejects a weak password as plain invalid input, without a code, and keeps the link', async () => {
    const user = await activeCustomer();
    const token = await issue(user.id);

    const res = await setPassword(token, 'weak').expect(400);

    expect(res.body.code).toBeUndefined();
    await setPassword(token).expect(200);
  });

  it.each(['PENDING', 'DISABLED'] as const)('stops a %s account from using its access token or refreshing', async (status) => {
    const user = await activeCustomer();
    const session = await login(user.email, OLD_PASSWORD).expect(200);
    // Ghi thẳng trạng thái, không tăng session_version: chỉ kiểm tra chốt trạng thái của JWT strategy và refresh.
    await prisma.user.update({ where: { id: user.id }, data: { status } });

    await me(session.body.accessToken).expect(401);
    await refresh(refreshCookieOf(session)).expect(401);
  });
});
