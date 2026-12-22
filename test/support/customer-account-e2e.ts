import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import type { PrismaService } from '#src/infrastructure/database/prisma.service.js';
import type { PasswordService } from '#src/modules/auth/services/password/password.service.js';
import type { AccountType, UserStatus } from '#src/generated/prisma/enums.js';
import { CLIENT_SURFACE_HEADER, surfaceFor } from './client-surface.js';
import { createTestUser } from './create-test-user.js';

export const VALID_PASSWORD = 'Abcde@123456789';

interface CustomerE2eContext {
  app: INestApplication;
  prisma: PrismaService;
  passwordService: PasswordService;
}

/**
 * Dữ liệu và request dùng chung của e2e Khách hàng back-office (API test và race test, Ticket 101). Nhận `context`
 * dạng hàm vì `app` chỉ có sau `beforeAll`.
 */
export function customerAccountE2e(context: () => CustomerE2eContext, emailDomain: string) {
  /** Chuỗi riêng của lần chạy này, nằm trong email của mọi Tài khoản test để `q` chỉ thấy dữ liệu của spec. */
  const tag = `t${Date.now()}${Math.random().toString(36).slice(2, 8)}`;
  const server = () => context().app.getHttpServer();
  const as = (token: string, req: request.Test) => req.set('Authorization', `Bearer ${token}`);
  const disableAs = (token: string, id: string) => as(token, request(server()).post(`/api/v1/admin/customers/${id}/disable`));
  const enableAs = (token: string, id: string) => as(token, request(server()).post(`/api/v1/admin/customers/${id}/enable`));
  const auditRows = (entityId: string, action: string) => context().prisma.auditLog.findMany({ where: { entityId, action } });
  const userOf = (id: string) => context().prisma.user.findUniqueOrThrow({ where: { id } });
  const refreshCookieOf = (res: request.Response) =>
    (res.headers['set-cookie'] as unknown as string[]).find((c) => c.startsWith('refresh_token='))!.split(';')[0];
  const meWith = (accessToken: string) => request(server()).get('/api/v1/me').set('Authorization', `Bearer ${accessToken}`);
  const refreshWith = (cookie: string) => request(server()).post('/api/v1/auth/refresh').set('Cookie', cookie);
  const loginCustomer = (email: string, password = VALID_PASSWORD) =>
    request(server()).post('/api/v1/auth/login').set(CLIENT_SURFACE_HEADER, surfaceFor('CUSTOMER')).send({ email, password });

  async function newUser(role: AccountType, over: { status?: UserStatus; passwordHash?: string | null; phone?: string; suffix?: string } = {}) {
    const { prisma, passwordService } = context();
    const user = await createTestUser(prisma, {
      emailDomain,
      emailSuffix: `${over.suffix ?? role.toLowerCase()}-${tag}-`,
      passwordHash: over.passwordHash === undefined ? await passwordService.hash(VALID_PASSWORD) : over.passwordHash,
      role,
      status: over.status,
      emailVerifiedAt: new Date(),
    });
    if (over.phone) await prisma.user.update({ where: { id: user.id }, data: { phone: over.phone } });
    return user;
  }

  async function userWithToken(role: AccountType) {
    const user = await newUser(role);
    const res = await request(server())
      .post('/api/v1/auth/login')
      .set(CLIENT_SURFACE_HEADER, surfaceFor(role))
      .send({ email: user.email, password: VALID_PASSWORD })
      .expect(200);
    return { id: user.id, email: user.email, token: res.body.accessToken as string };
  }

  /** Khách hàng Hoạt động đang có phiên: access token và cookie làm mới. */
  async function activeWithSession(suffix: string) {
    const user = await newUser('CUSTOMER', { suffix });
    const res = await loginCustomer(user.email).expect(200);
    return { id: user.id, email: user.email, accessToken: res.body.accessToken as string, refreshCookie: refreshCookieOf(res) };
  }

  /** Xoá mọi dòng test theo `emailDomain`, gồm audit, lịch sử truy cập và Lần khoá. */
  async function cleanup() {
    const { prisma } = context();
    const users = await prisma.user.findMany({ where: { email: { endsWith: emailDomain } }, select: { id: true } });
    const ids = users.map((u) => u.id);
    await prisma.dataAccessLog.deleteMany({ where: { OR: [{ staffUserId: { in: ids } }, { subjectUserId: { in: ids } }] } });
    await prisma.consent.deleteMany({ where: { userId: { in: ids } } });
    await prisma.auditLog.deleteMany({ where: { OR: [{ actorUserId: { in: ids } }, { entityId: { in: ids } }] } });
    await prisma.accountDisablement.deleteMany({ where: { OR: [{ userId: { in: ids } }, { disabledBy: { in: ids } }] } });
    await prisma.user.deleteMany({ where: { id: { in: ids } } });
  }

  return {
    tag,
    server,
    as,
    disableAs,
    enableAs,
    auditRows,
    userOf,
    refreshCookieOf,
    meWith,
    refreshWith,
    loginCustomer,
    newUser,
    userWithToken,
    activeWithSession,
    cleanup,
  };
}
