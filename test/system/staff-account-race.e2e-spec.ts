import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { PrismaService } from '#src/infrastructure/database/prisma.service.js';
import { PasswordService } from '#src/modules/auth/services/password/password.service.js';
import { createTestApp } from '../support/create-test-app.js';
import { MailSink } from '../support/mail-sink.js';
import { staffAccountE2e } from '../support/staff-account-e2e.js';

/** Khoá và đổi email Quản lý shop chạy song song với nhận Lời mời, làm mới phiên và quên mật khẩu (BR-AUTH-06; Ticket 121). */
describe('Staff account — races (e2e)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let passwordService: PasswordService;
  let adminToken: string;
  const mail = new MailSink();
  const { server, asAdmin, uniqueEmail, refreshCookieOf, userWithToken, setPassword, invitedStaff, activeStaff, cleanup } = staffAccountE2e(
    () => ({ app, prisma, passwordService, mail, adminToken }),
    '@staff-race.e2e-test.local',
  );

  beforeAll(async () => {
    const created = await createTestApp({ mailSender: mail });
    app = created.app;
    prisma = created.moduleFixture.get(PrismaService);
    passwordService = created.moduleFixture.get(PasswordService);
    ({ token: adminToken } = await userWithToken('ADMIN'));
  });

  afterAll(async () => {
    await cleanup();
    await app.close();
  });

  describe('concurrency', () => {
    it('BR-AUTH-06: disabling while the invitation is accepted leaves no valid session once the disable completes', async () => {
      const { id, token } = await invitedStaff();

      const [accepted] = await Promise.all([setPassword(token), asAdmin(request(server()).post(`/api/v1/admin/staff/${id}/disable`)).expect(200)]);

      expect((await prisma.user.findUniqueOrThrow({ where: { id } })).status).toBe('DISABLED');
      if (accepted.status === 200) {
        await request(server()).get('/api/v1/me').set('Authorization', `Bearer ${accepted.body.accessToken}`).expect(401);
        await request(server()).post('/api/v1/auth/refresh').set('Cookie', refreshCookieOf(accepted)).expect(401);
      } else {
        expect(accepted.status).toBe(400);
      }
    });

    it('BR-AUTH-06: changing the email while the invitation is accepted leaves no valid session and invites the new email', async () => {
      const { id, token } = await invitedStaff();
      const newEmail = uniqueEmail('race-accept-');

      const [accepted] = await Promise.all([
        setPassword(token),
        asAdmin(request(server()).patch(`/api/v1/admin/staff/${id}`))
          .send({ email: newEmail })
          .expect(200),
      ]);

      expect(await prisma.user.findUniqueOrThrow({ where: { id } })).toMatchObject({ email: newEmail, status: 'PENDING', passwordHash: null });
      if (accepted.status === 200) {
        await request(server()).get('/api/v1/me').set('Authorization', `Bearer ${accepted.body.accessToken}`).expect(401);
        await request(server()).post('/api/v1/auth/refresh').set('Cookie', refreshCookieOf(accepted)).expect(401);
      } else {
        expect(accepted.status).toBe(400);
      }
      await setPassword(token).expect(400);
      await setPassword(mail.lastTokenFor(newEmail)).expect(200);
    });

    it('BR-AUTH-06: disabling while the session refreshes leaves no valid session', async () => {
      const staff = await activeStaff();

      const [refreshed] = await Promise.all([
        request(server()).post('/api/v1/auth/refresh').set('Cookie', staff.refreshCookie),
        asAdmin(request(server()).post(`/api/v1/admin/staff/${staff.id}/disable`)).expect(200),
      ]);

      if (refreshed.status === 200) {
        await request(server()).get('/api/v1/me').set('Authorization', `Bearer ${refreshed.body.accessToken}`).expect(401);
        await request(server()).post('/api/v1/auth/refresh').set('Cookie', refreshCookieOf(refreshed)).expect(401);
      } else {
        expect(refreshed.status).toBe(401);
      }
      await request(server()).get('/api/v1/me').set('Authorization', `Bearer ${staff.accessToken}`).expect(401);
    });

    it('BR-AUTH-06: changing the email while the session refreshes leaves no valid old session', async () => {
      const staff = await activeStaff();
      const newEmail = uniqueEmail('race-');

      const [refreshed] = await Promise.all([
        request(server()).post('/api/v1/auth/refresh').set('Cookie', staff.refreshCookie),
        asAdmin(request(server()).patch(`/api/v1/admin/staff/${staff.id}`))
          .send({ email: newEmail })
          .expect(200),
      ]);

      if (refreshed.status === 200) {
        await request(server()).get('/api/v1/me').set('Authorization', `Bearer ${refreshed.body.accessToken}`).expect(401);
        await request(server()).post('/api/v1/auth/refresh').set('Cookie', refreshCookieOf(refreshed)).expect(401);
      } else {
        expect(refreshed.status).toBe(401);
      }
    });
  });

  describe('races with forgot-password', () => {
    const forgot = (email: string) => request(server()).post('/api/v1/auth/forgot-password').send({ email }).expect(200);
    const resetTokensMailedTo = (email: string) =>
      mail
        .to(email)
        .filter((m) => m.kind === 'password-reset')
        .map((m) => new URL(m.link).searchParams.get('token')!);

    it('BR-AUTH-06: a reset requested while the email changes never works for the old address, even after the new owner accepts', async () => {
      const staff = await activeStaff();
      const newEmail = uniqueEmail('race-reset-');

      await Promise.all([
        forgot(staff.email),
        asAdmin(request(server()).patch(`/api/v1/admin/staff/${staff.id}`))
          .send({ email: newEmail })
          .expect(200),
      ]);
      await setPassword(mail.lastTokenFor(newEmail)).expect(200);

      for (const token of resetTokensMailedTo(staff.email)) await setPassword(token).expect(400);
      expect(await prisma.authEmailToken.count({ where: { userId: staff.id, type: 'PASSWORD_RESET', usedAt: null, revokedAt: null } })).toBe(0);
    });

    it('BR-AUTH-06: a reset requested while the account is disabled never works, even after it is enabled again', async () => {
      const staff = await activeStaff();

      await Promise.all([forgot(staff.email), asAdmin(request(server()).post(`/api/v1/admin/staff/${staff.id}/disable`)).expect(200)]);
      await asAdmin(request(server()).post(`/api/v1/admin/staff/${staff.id}/enable`)).expect(200);

      for (const token of resetTokensMailedTo(staff.email)) await setPassword(token).expect(400);
      expect(await prisma.authEmailToken.count({ where: { userId: staff.id, type: 'PASSWORD_RESET', usedAt: null, revokedAt: null } })).toBe(0);
    });
  });
});
