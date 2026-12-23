import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import type { AccountType } from '#src/generated/prisma/enums.js';
import { FakeClock } from '#src/infrastructure/clock/testing/fake-clock.js';
import { PrismaService } from '#src/infrastructure/database/prisma.service.js';
import { AuthService, type EmailTokenType } from '#src/modules/auth/services/auth.service.js';
import { PasswordService } from '#src/modules/auth/services/password/password.service.js';
import { CLIENT_SURFACE_HEADER, surfaceFor } from '../../support/client-surface.js';
import { createTestApp } from '../../support/create-test-app.js';
import { createTestUser } from '../../support/create-test-user.js';

const TEST_EMAIL_DOMAIN = '@auth-time-limits.e2e-test.local';
const PASSWORD = 'Abcde@123456789';
const NEW_PASSWORD = 'NewAbcde@123456789';
const HOUR = 60 * 60 * 1000;
const DAY = 24 * HOUR;

/** Mốc thời gian của luật xác thực qua HTTP: app chạy với `FakeClock`, spec tua đồng hồ thay vì sửa timestamp trong DB. */
describe('Auth — link and session time limits by the clock (e2e)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let auth: AuthService;
  let passwords: PasswordService;
  const clock = new FakeClock();

  beforeAll(async () => {
    const created = await createTestApp({ clock });
    app = created.app;
    prisma = created.moduleFixture.get(PrismaService);
    auth = created.moduleFixture.get(AuthService);
    passwords = created.moduleFixture.get(PasswordService);
  });

  afterAll(async () => {
    await prisma.consent.deleteMany({ where: { user: { email: { endsWith: TEST_EMAIL_DOMAIN } } } });
    await prisma.user.deleteMany({ where: { email: { endsWith: TEST_EMAIL_DOMAIN } } });
    await app.close();
  });

  beforeEach(() => {
    clock.set(new Date());
  });

  const server = () => app.getHttpServer();

  describe('set-password links (BR-AUTH-02, BR-AUTH-04)', () => {
    const links = [
      ['an activation link', 'ACTIVATION', 24 * HOUR, { role: 'CUSTOMER', status: 'PENDING' }, { consent: true }],
      ['an invitation', 'INVITATION', 24 * HOUR, { role: 'STAFF', status: 'PENDING' }, {}],
      ['a password reset link', 'PASSWORD_RESET', HOUR, { role: 'CUSTOMER', status: 'ACTIVE' }, {}],
    ] as const;

    async function linkFor(type: EmailTokenType, account: { role: AccountType; status: 'PENDING' | 'ACTIVE' }) {
      const user = await createTestUser(prisma, {
        emailDomain: TEST_EMAIL_DOMAIN,
        emailSuffix: type.toLowerCase(),
        passwordHash: account.status === 'PENDING' ? null : await passwords.hash(PASSWORD),
        emailVerifiedAt: account.status === 'PENDING' ? null : new Date(),
        ...account,
      });
      const link = await auth.issueSetPasswordLink(user.id, type);
      return { user, token: new URL(link).searchParams.get('token')! };
    }

    function setPassword(token: string, extra: Record<string, unknown>) {
      return request(server())
        .post('/api/v1/auth/set-password')
        .send({ token, password: NEW_PASSWORD, ...extra });
    }

    it.each(links)(
      'BR-AUTH-02, BR-AUTH-04: %s still sets the password 1 ms before its TTL ends [TC-CLOCK-013]',
      async (_label, type, ttl, account, extra) => {
        const issuedAt = clock.now();
        const { user, token } = await linkFor(type, account);

        clock.set(new Date(issuedAt.getTime() + ttl - 1));
        const res = await setPassword(token, extra).expect(200);

        expect(res.body.accessToken).toEqual(expect.any(String));
        expect((await prisma.user.findUniqueOrThrow({ where: { id: user.id } })).status).toBe('ACTIVE');
      },
    );

    it.each(links)('BR-AUTH-02, BR-AUTH-04: %s is invalid_link once its TTL has passed [TC-CLOCK-013]', async (_label, type, ttl, account, extra) => {
      const issuedAt = clock.now();
      const { user, token } = await linkFor(type, account);

      clock.set(new Date(issuedAt.getTime() + ttl));
      const res = await setPassword(token, extra);

      expect(res.status).toBe(400);
      expect(res.body).toMatchObject({ statusCode: 400, code: 'invalid_link' });
      expect(await prisma.authEmailToken.count({ where: { userId: user.id, usedAt: { not: null } } })).toBe(0);
      expect((await prisma.user.findUniqueOrThrow({ where: { id: user.id } })).status).toBe(account.status);
    });
  });

  describe('sessions (BR-AUTH-05)', () => {
    function refreshCookieOf(res: request.Response): string {
      const cookies = ([] as string[]).concat(res.headers['set-cookie'] ?? []);
      const cookie = cookies.find((c) => c.startsWith('refresh_token='));
      if (!cookie) throw new Error('response has no refresh_token cookie');
      return cookie.split(';')[0];
    }

    async function login(role: AccountType) {
      const user = await createTestUser(prisma, {
        emailDomain: TEST_EMAIL_DOMAIN,
        emailSuffix: role.toLowerCase(),
        passwordHash: await passwords.hash(PASSWORD),
        emailVerifiedAt: new Date(),
        role,
      });
      const res = await request(server())
        .post('/api/v1/auth/login')
        .set(CLIENT_SURFACE_HEADER, surfaceFor(role))
        .send({ email: user.email, password: PASSWORD })
        .expect(200);
      return refreshCookieOf(res);
    }

    const refresh = (cookie: string) => request(server()).post('/api/v1/auth/refresh').set('Cookie', [cookie]);

    it.each(['CUSTOMER', 'STAFF', 'ADMIN'] as const)(
      'BR-AUTH-05: a %s session refreshes 1 ms before 7 days unused, each use restarts the 7 days, and it expires 1 ms after [TC-CLOCK-014]',
      async (role) => {
        const loggedInAt = clock.now().getTime();
        const first = await login(role);

        clock.set(new Date(loggedInAt + 7 * DAY - 1));
        const second = refreshCookieOf(await refresh(first).expect(200));

        clock.set(new Date(loggedInAt + 14 * DAY - 2));
        const third = refreshCookieOf(await refresh(second).expect(200));

        clock.set(new Date(loggedInAt + 21 * DAY - 1));
        const expired = await refresh(third).expect(401);
        expect(expired.body).toMatchObject({ statusCode: 401, message: 'Refresh token has expired' });
      },
    );
  });
});
