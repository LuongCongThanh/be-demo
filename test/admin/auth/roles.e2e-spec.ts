import { INestApplication } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import request from 'supertest';
import { PrismaService } from '#src/infrastructure/database/prisma.service.js';
import { PasswordService } from '#src/modules/auth/services/password/password.service.js';
import type { AccountType, UserStatus } from '#src/generated/prisma/enums.js';
import { ADMIN_PERMISSIONS, STAFF_PERMISSIONS } from '#src/security/contracts/role-permissions.js';
import { createTestUser } from '../../support/create-test-user.js';
import { CLIENT_SURFACE_HEADER, surfaceFor } from '../../support/client-surface.js';
import { createTestApp } from '../../support/create-test-app.js';

const TEST_EMAIL_DOMAIN = '@roles.e2e-test.local';
const VALID_PASSWORD = 'Abcde@123456789';
const MISSING_ID = '00000000-0000-0000-0000-000000000000';

describe('Four actors and the two fixed back-office roles (e2e)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let passwordService: PasswordService;

  beforeAll(async () => {
    const created = await createTestApp();
    app = created.app;
    prisma = created.moduleFixture.get(PrismaService);
    passwordService = created.moduleFixture.get(PasswordService);
  });

  afterAll(async () => {
    await prisma.user.deleteMany({ where: { email: { endsWith: TEST_EMAIL_DOMAIN } } });
    await app.close();
  });

  async function createUser(role: AccountType, status: UserStatus = 'ACTIVE') {
    return createTestUser(prisma, {
      emailDomain: TEST_EMAIL_DOMAIN,
      emailSuffix: `${role.toLowerCase()}-`,
      passwordHash: await passwordService.hash(VALID_PASSWORD),
      role,
      status,
      emailVerifiedAt: new Date(),
    });
  }

  async function login(email: string, role: AccountType) {
    return request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .set(CLIENT_SURFACE_HEADER, surfaceFor(role))
      .send({ email, password: VALID_PASSWORD });
  }

  async function tokenFor(role: AccountType): Promise<string> {
    const user = await createUser(role);
    const res = await login(user.email, role);
    expect(res.status).toBe(200);
    return res.body.accessToken;
  }

  it.each(['CUSTOMER', 'STAFF', 'ADMIN'] as const)('login and /me return account type "%s" as a single string', async (role) => {
    const user = await createUser(role);
    const loginRes = await login(user.email, role);

    expect(loginRes.status).toBe(200);
    expect(loginRes.body.user.role).toBe(role);
    expect(loginRes.body.user).not.toHaveProperty('roles');

    const meRes = await request(app.getHttpServer()).get('/api/v1/me').set('Authorization', `Bearer ${loginRes.body.accessToken}`).expect(200);
    expect(meRes.body.accountType).toBe(role);
    expect(meRes.body).not.toHaveProperty('roles');
  });

  it.each([
    ['CUSTOMER', []],
    ['STAFF', STAFF_PERMISSIONS],
    ['ADMIN', ADMIN_PERMISSIONS],
  ] as const)('/me returns the permissions of %s from the code constants; the token carries none', async (role, expected) => {
    const token = await tokenFor(role);
    const claims = new JwtService().decode<Record<string, unknown>>(token);
    expect(claims).not.toHaveProperty('permissions');
    expect(claims).not.toHaveProperty('roles');

    const meRes = await request(app.getHttpServer()).get('/api/v1/me').set('Authorization', `Bearer ${token}`).expect(200);
    // Customers have no permissions field at all (user-profile.md §4.2).
    expect(meRes.body.permissions ?? []).toEqual([...expected].sort());
  });

  it('refuses login for a DISABLED account', async () => {
    const user = await createUser('CUSTOMER', 'DISABLED');
    expect((await login(user.email, 'CUSTOMER')).status).toBe(401);
  });

  describe('catalog writes are ADMIN-only', () => {
    let staffToken: string;
    let adminToken: string;

    beforeAll(async () => {
      staffToken = await tokenFor('STAFF');
      adminToken = await tokenFor('ADMIN');
    });

    const writes: [string, string][] = [
      ['post', '/api/v1/admin/categories'],
      ['patch', `/api/v1/admin/categories/${MISSING_ID}`],
      ['delete', `/api/v1/admin/categories/${MISSING_ID}`],
      ['post', '/api/v1/admin/products'],
      ['patch', `/api/v1/admin/products/${MISSING_ID}`],
      ['post', `/api/v1/admin/products/${MISSING_ID}/archive`],
      ['post', `/api/v1/admin/products/${MISSING_ID}/variants`],
      ['patch', `/api/v1/admin/products/${MISSING_ID}/variants/${MISSING_ID}`],
      ['post', `/api/v1/admin/products/${MISSING_ID}/variants/${MISSING_ID}/archive`],
    ];

    it.each(writes)('STAFF gets 403 on %s %s', async (method, path) => {
      const agent = request(app.getHttpServer()) as unknown as Record<string, (p: string) => request.Test>;
      await agent[method](path).set('Authorization', `Bearer ${staffToken}`).send({}).expect(403);
    });

    it('ADMIN passes the role check (404/400 from the handler, not 403)', async () => {
      const res = await request(app.getHttpServer()).delete(`/api/v1/admin/categories/${MISSING_ID}`).set('Authorization', `Bearer ${adminToken}`);
      expect(res.status).toBe(404);
    });
  });

  describe('Admin-only routes', () => {
    let staffToken: string;

    beforeAll(async () => {
      staffToken = await tokenFor('STAFF');
    });

    const adminOnly: [string, string][] = [
      ['get', '/api/v1/admin/staff'],
      ['get', '/api/v1/admin/vouchers'],
      ['get', `/api/v1/admin/products/${MISSING_ID}/sale-prices`],
      ['post', '/api/v1/admin/sizes'],
    ];

    it.each(adminOnly)('STAFF gets 403 on %s %s', async (method, path) => {
      const agent = request(app.getHttpServer()) as unknown as Record<string, (p: string) => request.Test>;
      await agent[method](path).set('Authorization', `Bearer ${staffToken}`).send({}).expect(403);
    });

    it('STAFF reads the catalog it operates on (200)', async () => {
      await request(app.getHttpServer()).get('/api/v1/admin/products').set('Authorization', `Bearer ${staffToken}`).expect(200);
    });

    it('a STAFF token that claims extra permissions is still 403: permissions come from the account type only', async () => {
      const user = await createUser('STAFF');
      const jwt = new JwtService({ secret: app.get(ConfigService).getOrThrow<string>('JWT_ACCESS_SECRET') });
      const forged = jwt.sign({ sub: user.id, email: user.email, role: 'STAFF', permissions: ADMIN_PERMISSIONS, sessionVersion: 0 });

      await request(app.getHttpServer()).get('/api/v1/admin/staff').set('Authorization', `Bearer ${forged}`).expect(403);
    });
  });

  it('rejects an access token with the legacy roles[] payload (401)', async () => {
    const user = await createUser('ADMIN');
    const jwt = new JwtService({ secret: app.get(ConfigService).getOrThrow<string>('JWT_ACCESS_SECRET') });
    const legacy = jwt.sign({ sub: user.id, email: user.email, roles: ['ADMIN'], legacyVersion: 0 });

    await request(app.getHttpServer()).get('/api/v1/me').set('Authorization', `Bearer ${legacy}`).expect(401);
  });
});
