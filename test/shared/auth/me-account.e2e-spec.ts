import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { PrismaService } from '#src/infrastructure/database/prisma.service.js';
import { ADMIN_PERMISSIONS, STAFF_PERMISSIONS } from '#src/security/contracts/role-permissions.js';
import type { AccountType } from '#src/generated/prisma/enums.js';
import { BrowserCookieJar } from '../../support/browser-cookie-jar.js';
import { CLIENT_SURFACE_HEADER, surfaceFor } from '../../support/client-surface.js';
import { createTestApp } from '../../support/create-test-app.js';
import { TEST_PASSWORD, TestAccounts } from '../../support/test-accounts.js';

const EMAIL_DOMAIN = '@me-account.e2e-test.local';
const NEW_PASSWORD = 'NewXyz@987654321';
const ROLES = ['CUSTOMER', 'STAFF', 'ADMIN'] as const;

describe('Ticket 100 — /me for every account, PUT /me/password, logout-all (e2e)', () => {
  let app: INestApplication;
  let accounts: TestAccounts;
  let prisma: PrismaService;

  beforeAll(async () => {
    const created = await createTestApp();
    app = created.app;
    accounts = new TestAccounts(app, created.moduleFixture, EMAIL_DOMAIN);
    prisma = created.moduleFixture.get(PrismaService);
  });

  afterAll(async () => {
    await accounts.cleanup();
    await app.close();
  });

  const server = () => app.getHttpServer();

  /** One signed-in browser: refresh cookie in a real jar, access token kept in memory like the web apps do. */
  class Browser {
    readonly jar = new BrowserCookieJar();
    accessToken = '';

    constructor(readonly role: AccountType) {}

    async login(email: string, password = TEST_PASSWORD): Promise<this> {
      const res = await this.call('post', '/api/v1/auth/login', { email, password }).set(CLIENT_SURFACE_HEADER, surfaceFor(this.role)).expect(200);
      this.accessToken = res.body.accessToken as string;
      return this;
    }

    /** Sends what a browser would: the cookies matching the path, plus the in-memory access token. */
    call(method: 'get' | 'post' | 'put' | 'patch', path: string, body?: object) {
      const req = request(server())[method](path);
      const cookie = this.jar.headerFor(path);
      if (cookie) req.set('Cookie', cookie);
      if (this.accessToken) req.set('Authorization', `Bearer ${this.accessToken}`);
      if (body) req.send(body);
      return req.on('response', (res: request.Response) => this.jar.store(res));
    }

    me() {
      return this.call('get', '/api/v1/me');
    }

    async refresh() {
      const res = await this.call('post', '/api/v1/auth/refresh');
      if (res.status === 200) this.accessToken = res.body.accessToken as string;
      return res;
    }
  }

  async function signedIn(role: AccountType) {
    const account = await accounts.create(role);
    return { account, browserA: await new Browser(role).login(account.email), deviceB: await new Browser(role).login(account.email) };
  }

  const withToken = (token: string) => request(server()).get('/api/v1/me').set('Authorization', `Bearer ${token}`);

  describe('GET /me', () => {
    it('401 without a token', async () => {
      await request(server()).get('/api/v1/me').expect(401);
    });

    it('US-506: a customer gets profile, locales and sign-in methods, and no role or permissions', async () => {
      const { account, browserA } = await signedIn('CUSTOMER');

      const res = await browserA.me().expect(200);

      expect(res.body).toEqual({
        id: account.id,
        email: account.email,
        fullName: expect.any(String),
        accountType: 'CUSTOMER',
        phone: expect.any(String),
        interfaceLocale: 'vi',
        emailLocale: 'vi',
        hasPassword: true,
        googleLinked: false,
      });
    });

    it('US-507 AC3: a Google-only customer has hasPassword false and googleLinked true', async () => {
      const { account, browserA } = await signedIn('CUSTOMER');
      await prisma.user.update({ where: { id: account.id }, data: { passwordHash: null, googleSubject: `g-${account.id}` } });

      expect((await browserA.me().expect(200)).body).toMatchObject({ hasPassword: false, googleLinked: true });
    });

    it.each([
      ['STAFF', STAFF_PERMISSIONS],
      ['ADMIN', ADMIN_PERMISSIONS],
    ] as const)('US-1204: a %s gets the role and its permissions from the code constants, and no customer fields', async (role, permissions) => {
      const { account, browserA } = await signedIn(role);

      const res = await browserA.me().expect(200);

      expect(res.body).toEqual({
        id: account.id,
        email: account.email,
        fullName: expect.any(String),
        accountType: role,
        role,
        permissions: [...permissions].sort(),
      });
    });
  });

  describe('PATCH /me', () => {
    it.each(['STAFF', 'ADMIN'] as const)('US-1204 AC1: a %s changes the name', async (role) => {
      const { browserA } = await signedIn(role);

      const res = await browserA.call('patch', '/api/v1/me', { fullName: 'Quan Ly Moi' }).expect(200);

      expect(res.body).toMatchObject({ fullName: 'Quan Ly Moi', role });
    });

    it.each([{ phone: '0912345678' }, { interfaceLocale: 'en' }, { emailLocale: 'en' }, { email: `x${EMAIL_DOMAIN}` }])(
      'US-1204 AC1: a STAFF sending %o is 400 and nothing changes',
      async (body) => {
        const { account, browserA } = await signedIn('STAFF');
        const before = await prisma.user.findUniqueOrThrow({ where: { id: account.id } });

        await browserA.call('patch', '/api/v1/me', { fullName: 'Khong Doi', ...body }).expect(400);

        expect(await prisma.user.findUniqueOrThrow({ where: { id: account.id } })).toEqual(before);
      },
    );
  });

  describe('PUT /me/password', () => {
    it.each(ROLES)(
      'BR-AUTH-03, BR-AUTH-06: a %s changes the password; this browser keeps working with the new pair, every old token of both devices is 401',
      async (role) => {
        const { account, browserA, deviceB } = await signedIn(role);
        const oldAccessA = browserA.accessToken;
        const oldAccessB = deviceB.accessToken;
        const oldRefreshA = browserA.jar.valueOf('refresh_token');
        // The refresh cookie is scoped to /api/v1/auth: the browser does not send it to /api/v1/me/password.
        expect(browserA.jar.headerFor('/api/v1/me/password')).toBeUndefined();

        const res = await browserA.call('put', '/api/v1/me/password', { currentPassword: TEST_PASSWORD, newPassword: NEW_PASSWORD }).expect(200);
        browserA.accessToken = res.body.accessToken as string;

        expect(res.body.user).toMatchObject({ id: account.id, role });
        expect(browserA.jar.valueOf('refresh_token')).not.toBe(oldRefreshA);
        await browserA.me().expect(200);
        await withToken(oldAccessA).expect(401);
        await withToken(oldAccessB).expect(401);
        await deviceB.refresh().then((r) => expect(r.status).toBe(401));
        // Device B presenting its revoked token is not reuse: browser A's new session survives it.
        await browserA.refresh().then((r) => expect(r.status).toBe(200));
        await browserA.me().expect(200);

        await request(server())
          .post('/api/v1/auth/login')
          .set(CLIENT_SURFACE_HEADER, surfaceFor(role))
          .send({ email: account.email, password: TEST_PASSWORD })
          .expect(401);
        await new Browser(role).login(account.email, NEW_PASSWORD);
      },
    );

    it('US-507 AC1: a wrong current password is 400 current_password_incorrect; password and sessions unchanged', async () => {
      const { account, browserA, deviceB } = await signedIn('CUSTOMER');

      const res = await browserA.call('put', '/api/v1/me/password', { currentPassword: 'Wrong@1234', newPassword: NEW_PASSWORD }).expect(400);

      expect(res.body.code).toBe('current_password_incorrect');
      await browserA.me().expect(200);
      await deviceB.refresh().then((r) => expect(r.status).toBe(200));
      await new Browser('CUSTOMER').login(account.email, TEST_PASSWORD);
    });

    it('US-507 AC3: a Google-only customer is 400 password_not_set; sessions unchanged', async () => {
      const { account, browserA, deviceB } = await signedIn('CUSTOMER');
      await prisma.user.update({ where: { id: account.id }, data: { passwordHash: null, googleSubject: `g-${account.id}` } });

      const res = await browserA.call('put', '/api/v1/me/password', { currentPassword: TEST_PASSWORD, newPassword: NEW_PASSWORD }).expect(400);

      expect(res.body.code).toBe('password_not_set');
      expect((await prisma.user.findUniqueOrThrow({ where: { id: account.id } })).passwordHash).toBeNull();
      await browserA.me().expect(200);
      await deviceB.refresh().then((r) => expect(r.status).toBe(200));
    });

    it('400 for a weak new password and 401 without a token', async () => {
      const { browserA } = await signedIn('CUSTOMER');

      await browserA.call('put', '/api/v1/me/password', { currentPassword: TEST_PASSWORD, newPassword: 'short' }).expect(400);
      await request(server()).put('/api/v1/me/password').send({ currentPassword: TEST_PASSWORD, newPassword: NEW_PASSWORD }).expect(401);
    });

    it('BR-AUTH-06: a refresh racing the password change never leaves an old-version session alive', async () => {
      const { browserA, deviceB } = await signedIn('CUSTOMER');

      const [changed, refreshed] = await Promise.all([
        browserA.call('put', '/api/v1/me/password', { currentPassword: TEST_PASSWORD, newPassword: NEW_PASSWORD }),
        deviceB.call('post', '/api/v1/auth/refresh'),
      ]);

      expect(changed.status).toBe(200);
      browserA.accessToken = changed.body.accessToken as string;
      if (refreshed.status === 200) await withToken(refreshed.body.accessToken as string).expect(401);
      await deviceB.refresh().then((r) => expect(r.status).toBe(401));
      await browserA.refresh().then((r) => expect(r.status).toBe(200));
      await browserA.me().expect(200);
    });
  });

  describe('POST /auth/logout-all', () => {
    it('BR-AUTH-06: every access and refresh token of every device is 401 at once, and no new session is issued', async () => {
      const { browserA, deviceB } = await signedIn('STAFF');
      const accessB = deviceB.accessToken;

      const res = await browserA.call('post', '/api/v1/auth/logout-all').expect(200);

      expect(res.body).not.toHaveProperty('accessToken');
      expect(browserA.jar.valueOf('refresh_token')).toBeUndefined();
      await browserA.me().expect(401);
      await withToken(accessB).expect(401);
      await deviceB.refresh().then((r) => expect(r.status).toBe(401));
    });

    it('BR-AUTH-06: a refresh racing logout-all never leaves a session alive', async () => {
      const { browserA, deviceB } = await signedIn('CUSTOMER');

      const [, refreshed] = await Promise.all([
        browserA.call('post', '/api/v1/auth/logout-all').expect(200),
        deviceB.call('post', '/api/v1/auth/refresh'),
      ]);

      if (refreshed.status === 200) await withToken(refreshed.body.accessToken as string).expect(401);
      await deviceB.refresh().then((r) => expect(r.status).toBe(401));
    });
  });
});
