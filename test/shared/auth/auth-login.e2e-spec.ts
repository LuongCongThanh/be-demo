import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { PrismaService } from '#src/infrastructure/database/prisma.service.js';
import { PasswordService } from '#src/modules/auth/services/password/password.service.js';
import type { AccountType } from '#src/generated/prisma/enums.js';
import { createTestUser } from '../../support/create-test-user.js';
import { createTestApp } from '../../support/create-test-app.js';
import { CLIENT_SURFACE_HEADER } from '../../support/client-surface.js';

const TEST_EMAIL_DOMAIN = '@auth-login.e2e-test.local';
const VALID_PASSWORD = 'Abcde@123456789';

describe('Auth — POST /auth/login (e2e)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let passwordService: PasswordService;

  beforeAll(async () => {
    const created = await createTestApp();
    app = created.app;
    const moduleFixture = created.moduleFixture;

    prisma = moduleFixture.get(PrismaService);
    passwordService = moduleFixture.get(PasswordService);
  });

  afterAll(async () => {
    await app.close();
  });

  beforeEach(async () => {
    await prisma.user.deleteMany({
      where: { email: { endsWith: TEST_EMAIL_DOMAIN } },
    });
  });

  async function createUser(
    emailSuffix: string,
    overrides: { role?: AccountType; status?: 'ACTIVE' | 'DISABLED'; emailVerifiedAt?: Date | null } = {},
  ) {
    const passwordHash = await passwordService.hash(VALID_PASSWORD);

    return createTestUser(prisma, {
      emailDomain: TEST_EMAIL_DOMAIN,
      emailSuffix,
      passwordHash,
      role: overrides.role,
      status: overrides.status,
      // Login cần email đã verify theo mặc định để test happy-path không
      // phải tự truyền overrides mỗi lần — chỉ case cố tình test "chưa
      // verify" mới truyền `emailVerifiedAt: null`.
      emailVerifiedAt: overrides.emailVerifiedAt === undefined ? new Date() : overrides.emailVerifiedAt,
    });
  }

  function login(body: object, surface: string | null = 'storefront') {
    const req = request(app.getHttpServer()).post('/api/v1/auth/login');
    return surface === null ? req.send(body) : req.set(CLIENT_SURFACE_HEADER, surface).send(body);
  }

  /** Body lỗi bỏ `requestId` (khác nhau ở mỗi request); phần còn lại phải giống hệt nhau. */
  function errorBody(body: Record<string, unknown>) {
    const { requestId, ...rest } = body;
    expect(requestId).toEqual(expect.any(String));
    return rest;
  }

  it('logs in with correct credentials: access token + user in body, refresh token only in cookie', async () => {
    const user = await createUser('valid');

    const res = await login({ email: user.email, password: VALID_PASSWORD }).expect(200);

    expect(res.body.accessToken).toEqual(expect.any(String));
    expect(res.body.user).toEqual({
      id: user.id,
      email: user.email,
      fullName: user.fullName,
      role: 'CUSTOMER',
      emailVerified: true,
    });
    expect(res.body).not.toHaveProperty('refreshToken');

    const setCookie = res.headers['set-cookie'];
    expect(setCookie).toBeDefined();
    const refreshCookie = (setCookie as unknown as string[]).find((c) => c.startsWith('refresh_token='));
    expect(refreshCookie).toBeDefined();
    expect(refreshCookie).toMatch(/HttpOnly/i);
    expect(refreshCookie).toMatch(/Secure/i);
    expect(refreshCookie).toMatch(/SameSite=Strict/i);
  });

  it('returns the same 401 for a non-existent email and for a wrong password', async () => {
    const user = await createUser('wrong-pw');

    const nonExistent = await login({ email: `nobody${Date.now()}${TEST_EMAIL_DOMAIN}`, password: VALID_PASSWORD }).expect(401);
    const wrongPassword = await login({ email: user.email, password: 'wrong-password' }).expect(401);

    expect(nonExistent.body.message).toEqual(wrongPassword.body.message);
  });

  it('rejects a DISABLED account, even with the correct password', async () => {
    const user = await createUser('disabled', { status: 'DISABLED' });

    await login({ email: user.email, password: VALID_PASSWORD }).expect(401);
  });

  it('rejects an account whose email is not yet verified, even with the correct password', async () => {
    const user = await createUser('unverified', { emailVerifiedAt: null });

    await login({ email: user.email, password: VALID_PASSWORD }).expect(401);
  });

  it('returns 400 when the request body fails validation', async () => {
    await login({ email: 'not-an-email', password: VALID_PASSWORD }).expect(400);
  });

  describe('X-Client-Surface (BR-AUTH-08)', () => {
    it.each([
      ['CUSTOMER', 'storefront'],
      ['STAFF', 'backoffice'],
      ['ADMIN', 'backoffice'],
    ] as const)('accepts %s on the %s surface', async (role, surface) => {
      const user = await createUser(`ok-${role.toLowerCase()}-`, { role });

      const res = await login({ email: user.email, password: VALID_PASSWORD }, surface).expect(200);

      expect(res.body.user.role).toBe(role);
    });

    it.each([
      ['CUSTOMER', 'backoffice'],
      ['STAFF', 'storefront'],
      ['ADMIN', 'storefront'],
    ] as const)('rejects %s on the %s surface with exactly the wrong-password body and no session', async (role, surface) => {
      const user = await createUser(`wrong-surface-${role.toLowerCase()}-`, { role });

      const wrongSurface = await login({ email: user.email, password: VALID_PASSWORD }, surface).expect(401);
      const wrongPassword = await login({ email: user.email, password: 'wrong-password' }, surface).expect(401);

      expect(errorBody(wrongSurface.body)).toEqual(errorBody(wrongPassword.body));
      expect(wrongSurface.body).not.toHaveProperty('code');
      expect(wrongSurface.headers['set-cookie']).toBeUndefined();
      expect(await prisma.refreshToken.count({ where: { userId: user.id } })).toBe(0);
    });

    it('returns 400 when the header is missing', async () => {
      const user = await createUser('no-surface');

      const res = await login({ email: user.email, password: VALID_PASSWORD }, null).expect(400);

      expect(res.body.message).toContain(CLIENT_SURFACE_HEADER);
    });

    it('returns 400 for an unknown header value', async () => {
      const user = await createUser('bad-surface');

      await login({ email: user.email, password: VALID_PASSWORD }, 'admin').expect(400);
      await login({ email: user.email, password: VALID_PASSWORD }, 'Storefront').expect(400);
    });

    it('is ignored by other routes: an unknown value does not fail them, and none requires it', async () => {
      await request(app.getHttpServer()).get('/api/v1/health/live').set(CLIENT_SURFACE_HEADER, 'nonsense').expect(200);
      // Without a refresh cookie the route answers its own 401, not the header's 400.
      await request(app.getHttpServer()).post('/api/v1/auth/refresh').expect(401);
    });
  });
});
