import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import type { PrismaService } from '#src/infrastructure/database/prisma.service.js';
import type { PasswordService } from '#src/modules/auth/services/password/password.service.js';
import type { AccountType } from '#src/generated/prisma/enums.js';
import { CLIENT_SURFACE_HEADER, surfaceFor } from './client-surface.js';
import { createTestUser } from './create-test-user.js';
import type { MailSink } from './mail-sink.js';

export const VALID_PASSWORD = 'Abcde@123456789';
const STAFF_PASSWORD = 'Staff@1234567890';

interface StaffE2eContext {
  app: INestApplication;
  prisma: PrismaService;
  passwordService: PasswordService;
  mail: MailSink;
  /** Access token của Admin gọi `/admin/staff`; có sau `beforeAll`. */
  adminToken: string;
}

/**
 * Dữ liệu và request dùng chung của e2e Quản lý shop (API test và race test, Ticket 121). Nhận `context` dạng hàm vì
 * `app` và `adminToken` chỉ có sau `beforeAll`.
 */
export function staffAccountE2e(context: () => StaffE2eContext, emailDomain: string) {
  const server = () => context().app.getHttpServer();
  const asAdmin = (req: request.Test) => req.set('Authorization', `Bearer ${context().adminToken}`);
  const uniqueEmail = (prefix: string) => `${prefix}${Date.now()}${Math.random().toString(36).slice(2)}${emailDomain}`;
  const refreshCookieOf = (res: request.Response) =>
    (res.headers['set-cookie'] as unknown as string[]).find((c) => c.startsWith('refresh_token='))!.split(';')[0];

  function login(email: string, role: AccountType = 'STAFF', password = STAFF_PASSWORD) {
    return request(server()).post('/api/v1/auth/login').set(CLIENT_SURFACE_HEADER, surfaceFor(role)).send({ email, password });
  }

  async function userWithToken(role: AccountType) {
    const { prisma, passwordService } = context();
    const user = await createTestUser(prisma, {
      emailDomain,
      emailSuffix: `${role.toLowerCase()}-`,
      passwordHash: await passwordService.hash(VALID_PASSWORD),
      role,
      emailVerifiedAt: new Date(),
    });
    const res = await login(user.email, role, VALID_PASSWORD).expect(200);
    return { id: user.id, email: user.email, token: res.body.accessToken as string };
  }

  const invite = (email: string) => asAdmin(request(server()).post('/api/v1/admin/staff')).send({ email });
  const setPassword = (token: string) => request(server()).post('/api/v1/auth/set-password').send({ token, password: STAFF_PASSWORD });

  async function invitedStaff() {
    const email = uniqueEmail('staff-');
    const res = await invite(email).expect(201);
    return { id: res.body.id as string, email, body: res.body, token: context().mail.lastTokenFor(email) };
  }

  /** Mời rồi chấp nhận: Quản lý shop Hoạt động, có phiên back-office. */
  async function activeStaff() {
    const staff = await invitedStaff();
    const accepted = await setPassword(staff.token).expect(200);
    return { ...staff, accessToken: accepted.body.accessToken as string, refreshCookie: refreshCookieOf(accepted) };
  }

  /** Xoá mọi dòng test theo `emailDomain`, gồm audit, lịch sử truy cập và Lần khoá. */
  async function cleanup() {
    const { prisma } = context();
    const users = await prisma.user.findMany({ where: { email: { endsWith: emailDomain } }, select: { id: true } });
    const ids = users.map((u) => u.id);
    await prisma.dataAccessLog.deleteMany({ where: { OR: [{ staffUserId: { in: ids } }, { subjectUserId: { in: ids } }] } });
    await prisma.auditLog.deleteMany({ where: { OR: [{ actorUserId: { in: ids } }, { entityId: { in: ids } }] } });
    await prisma.accountDisablement.deleteMany({ where: { OR: [{ userId: { in: ids } }, { disabledBy: { in: ids } }] } });
    await prisma.user.deleteMany({ where: { id: { in: ids } } });
  }

  return { server, asAdmin, uniqueEmail, refreshCookieOf, login, userWithToken, invite, setPassword, invitedStaff, activeStaff, cleanup };
}
