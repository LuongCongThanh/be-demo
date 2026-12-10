import { INestApplication } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import request from 'supertest';
import { vi } from 'vitest';
import { PrismaService } from '#src/infrastructure/database/prisma.service.js';
import { AuditLog } from '#src/infrastructure/audit/audit-log.port.js';
import { PasswordService } from '#src/modules/auth/services/password/password.service.js';
import type { AccountType } from '#src/generated/prisma/enums.js';
import { createTestUser } from '../../support/create-test-user.js';
import { CLIENT_SURFACE_HEADER, surfaceFor } from '../../support/client-surface.js';
import { createTestApp } from '../../support/create-test-app.js';
import { MailSink } from '../../support/mail-sink.js';

const TEST_EMAIL_DOMAIN = '@admin-staff.e2e-test.local';
const VALID_PASSWORD = 'Abcde@123456789';
const STAFF_PASSWORD = 'Staff@1234567890';
const MISSING_ID = '00000000-0000-0000-0000-000000000000';

/** Admin quản lý Quản lý shop bằng Lời mời (US-1001, US-1201, Ticket 97). */
describe('Admin — staff management (e2e)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let passwordService: PasswordService;
  let auditLog: AuditLog;
  let policyVersion: string;
  let adminToken: string;
  let adminId: string;
  let customer: { id: string; email: string; token: string };
  let staffToken: string;
  const mail = new MailSink();

  beforeAll(async () => {
    const created = await createTestApp({ mailSender: mail });
    app = created.app;
    prisma = created.moduleFixture.get(PrismaService);
    passwordService = created.moduleFixture.get(PasswordService);
    auditLog = created.moduleFixture.get(AuditLog);
    policyVersion = created.moduleFixture.get(ConfigService).getOrThrow<string>('PRIVACY_POLICY_VERSION');

    ({ token: adminToken, id: adminId } = await userWithToken('ADMIN'));
    customer = await userWithToken('CUSTOMER');
    ({ token: staffToken } = await userWithToken('STAFF'));
  });

  afterAll(async () => {
    const users = await prisma.user.findMany({ where: { email: { endsWith: TEST_EMAIL_DOMAIN } }, select: { id: true } });
    const ids = users.map((u) => u.id);
    await prisma.auditLog.deleteMany({ where: { OR: [{ actorUserId: { in: ids } }, { entityId: { in: ids } }] } });
    await prisma.accountDisablement.deleteMany({ where: { OR: [{ userId: { in: ids } }, { disabledBy: { in: ids } }] } });
    await prisma.user.deleteMany({ where: { id: { in: ids } } });
    await app.close();
  });

  const server = () => app.getHttpServer();
  const asAdmin = (req: request.Test) => req.set('Authorization', `Bearer ${adminToken}`);
  const uniqueEmail = (prefix: string) => `${prefix}${Date.now()}${Math.random().toString(36).slice(2)}${TEST_EMAIL_DOMAIN}`;
  const auditRows = (entityId: string, action: string) => prisma.auditLog.findMany({ where: { entityId, action } });
  const refreshCookieOf = (res: request.Response) =>
    (res.headers['set-cookie'] as unknown as string[]).find((c) => c.startsWith('refresh_token='))!.split(';')[0];

  async function userWithToken(role: AccountType) {
    const user = await createTestUser(prisma, {
      emailDomain: TEST_EMAIL_DOMAIN,
      emailSuffix: `${role.toLowerCase()}-`,
      passwordHash: await passwordService.hash(VALID_PASSWORD),
      role,
      emailVerifiedAt: new Date(),
    });
    const res = await login(user.email, role, VALID_PASSWORD).expect(200);
    return { id: user.id, email: user.email, token: res.body.accessToken as string };
  }

  function login(email: string, role: AccountType = 'STAFF', password = STAFF_PASSWORD) {
    return request(server()).post('/api/v1/auth/login').set(CLIENT_SURFACE_HEADER, surfaceFor(role)).send({ email, password });
  }

  const invite = (email: string) => asAdmin(request(server()).post('/api/v1/admin/staff')).send({ email });
  const setPassword = (token: string) => request(server()).post('/api/v1/auth/set-password').send({ token, password: STAFF_PASSWORD });
  const getStaff = (id: string) => asAdmin(request(server()).get(`/api/v1/admin/staff/${id}`));

  async function invitedStaff() {
    const email = uniqueEmail('staff-');
    const res = await invite(email).expect(201);
    return { id: res.body.id as string, email, body: res.body, token: mail.lastTokenFor(email) };
  }

  /** Mời rồi chấp nhận: Quản lý shop Hoạt động, có phiên back-office. */
  async function activeStaff() {
    const staff = await invitedStaff();
    const accepted = await setPassword(staff.token).expect(200);
    return { ...staff, accessToken: accepted.body.accessToken as string, refreshCookie: refreshCookieOf(accepted) };
  }

  describe('role separation', () => {
    it('US-1001: STAFF and CUSTOMER get 403 on /admin/staff', async () => {
      for (const token of [staffToken, customer.token]) {
        await request(server()).get('/api/v1/admin/staff').set('Authorization', `Bearer ${token}`).expect(403);
        await request(server())
          .post('/api/v1/admin/staff')
          .set('Authorization', `Bearer ${token}`)
          .send({ email: uniqueEmail('x-') })
          .expect(403);
      }
    });

    it('US-1204: STAFF reads its own account on GET /me (Ticket 100)', async () => {
      const res = await request(server()).get('/api/v1/me').set('Authorization', `Bearer ${staffToken}`).expect(200);
      expect(res.body).toMatchObject({ accountType: 'STAFF', role: 'STAFF' });
    });
  });

  describe('invitations', () => {
    it('US-1001 AC1, US-1201, BR-AUTH-10: invite → set password → back-office login, with no name until the staff member fills it in', async () => {
      const { id, email, body, token } = await invitedStaff();

      expect(body).toMatchObject({ id, email, fullName: null, status: 'PENDING', role: 'STAFF', invitationStatus: 'PENDING' });
      expect(new Date(body.invitationExpiresAt).getTime()).toBeGreaterThan(Date.now() + 23 * 60 * 60 * 1000);
      expect(mail.to(email)).toEqual([{ kind: 'staff-invitation', to: email, link: expect.stringContaining('/set-password?token='), locale: 'vi' }]);
      expect(await auditRows(id, 'staff.invite')).toHaveLength(1);
      expect(await prisma.user.findUniqueOrThrow({ where: { id } })).toMatchObject({ passwordHash: null, phone: null, emailVerifiedAt: null });

      const accepted = await setPassword(token).expect(200);
      expect(accepted.body.user).toMatchObject({ id, fullName: null, role: 'STAFF', emailVerified: true });
      expect(await prisma.consent.count({ where: { userId: id } })).toBe(0);

      const signedIn = await login(email).expect(200);
      expect(signedIn.body.user).toMatchObject({ id, fullName: null, role: 'STAFF' });
      expect((await getStaff(id).expect(200)).body).toMatchObject({ status: 'ACTIVE', invitationStatus: 'ACCEPTED' });
    });

    it('BR-AUTH-01, US-1001 AC1: inviting an email that already belongs to any account (staff or customer) is 409', async () => {
      const { email } = await invitedStaff();
      await invite(email).expect(409);
      await invite(customer.email).expect(409);
    });

    it('US-1001 AC1: rejects a body with a password or name (only the email is accepted)', async () => {
      await asAdmin(request(server()).post('/api/v1/admin/staff'))
        .send({ email: uniqueEmail('x-'), password: VALID_PASSWORD })
        .expect(400);
    });

    it('BR-AUTH-02, US-1001 AC4: resending makes the previous link invalid and mails a new one', async () => {
      const { id, email, token: oldToken } = await invitedStaff();

      await asAdmin(request(server()).post(`/api/v1/admin/staff/${id}/invitations`)).expect(201);

      const newToken = mail.lastTokenFor(email);
      expect(newToken).not.toBe(oldToken);
      expect((await setPassword(oldToken).expect(400)).body).toMatchObject({ code: 'invalid_link' });
      await setPassword(newToken).expect(200);
      expect(await auditRows(id, 'staff.invitation.resend')).toHaveLength(1);
    });

    it('US-1001 AC4: resending to an ACTIVE staff account is 409', async () => {
      const { id } = await activeStaff();
      await asAdmin(request(server()).post(`/api/v1/admin/staff/${id}/invitations`)).expect(409);
    });

    it('US-1001 AC3: a staff account created before invitations has no invitation status', async () => {
      const legacy = await createTestUser(prisma, {
        emailDomain: TEST_EMAIL_DOMAIN,
        emailSuffix: 'legacy-',
        role: 'STAFF',
        emailVerifiedAt: new Date(),
      });
      expect((await getStaff(legacy.id).expect(200)).body).toMatchObject({ invitationStatus: null, invitationExpiresAt: null });
    });

    it('US-1001 AC1: rolls back the whole invitation when the audit write fails: no account, no email', async () => {
      const email = uniqueEmail('rollback-');
      const spy = vi.spyOn(auditLog, 'record').mockRejectedValueOnce(new Error('audit down'));
      try {
        await invite(email).expect(500);
      } finally {
        spy.mockRestore();
      }
      expect(await prisma.user.findUnique({ where: { email } })).toBeNull();
      expect(mail.to(email)).toEqual([]);
    });
  });

  describe('read and update', () => {
    it('US-1001 AC3: lists only STAFF accounts with their invitation; an admin, customer or missing id is 404', async () => {
      const { id } = await invitedStaff();
      const res = await asAdmin(request(server()).get('/api/v1/admin/staff?limit=100')).expect(200);

      const row = res.body.data.find((s: { id: string }) => s.id === id);
      expect(row).toMatchObject({ invitationStatus: 'PENDING', fullName: null });
      expect(res.body.data.map((s: { id: string }) => s.id)).not.toContain(adminId);
      for (const other of [adminId, customer.id, MISSING_ID]) {
        await getStaff(other).expect(404);
        await asAdmin(request(server()).patch(`/api/v1/admin/staff/${other}`))
          .send({ fullName: 'Hijack' })
          .expect(404);
        await asAdmin(request(server()).post(`/api/v1/admin/staff/${other}/invitations`)).expect(404);
        await asAdmin(request(server()).post(`/api/v1/admin/staff/${other}/disable`)).expect(404);
      }
    });

    it('US-1001 AC5: renames a staff account and audits only the changed name; the same name writes nothing', async () => {
      const { id } = await invitedStaff();
      const res = await asAdmin(request(server()).patch(`/api/v1/admin/staff/${id}`))
        .send({ fullName: 'Ten Moi' })
        .expect(200);
      expect(res.body.fullName).toBe('Ten Moi');

      await asAdmin(request(server()).patch(`/api/v1/admin/staff/${id}`))
        .send({ fullName: 'Ten Moi' })
        .expect(200);
      const rows = await auditRows(id, 'staff.update');
      expect(rows).toHaveLength(1);
      expect(rows[0]).toMatchObject({ before: { fullName: null }, after: { fullName: 'Ten Moi' } });
    });

    it('BR-AUTH-06, US-1001 AC5: changing the email ends the old session, clears the password and invites the new email', async () => {
      const staff = await activeStaff();
      const newEmail = uniqueEmail('moved-');

      const res = await asAdmin(request(server()).patch(`/api/v1/admin/staff/${staff.id}`))
        .send({ email: newEmail })
        .expect(200);

      expect(res.body).toMatchObject({ email: newEmail, status: 'PENDING', invitationStatus: 'PENDING' });
      await request(server()).get('/api/v1/me').set('Authorization', `Bearer ${staff.accessToken}`).expect(401);
      await request(server()).post('/api/v1/auth/refresh').set('Cookie', staff.refreshCookie).expect(401);
      await login(staff.email).expect(401);
      await login(newEmail).expect(401);
      expect(mail.to(newEmail).map((m) => m.kind)).toEqual(['staff-invitation']);
      expect((await auditRows(staff.id, 'staff.update'))[0]).toMatchObject({
        before: { email: staff.email, status: 'ACTIVE' },
        after: { email: newEmail, status: 'PENDING' },
      });

      await setPassword(mail.lastTokenFor(newEmail)).expect(200);
      await login(newEmail).expect(200);
    });

    it('US-1001 AC5: changing the email of a DISABLED account keeps it DISABLED and invites no one until the admin enables and resends', async () => {
      const staff = await activeStaff();
      await asAdmin(request(server()).post(`/api/v1/admin/staff/${staff.id}/disable`)).expect(200);
      const newEmail = uniqueEmail('moved-disabled-');

      const res = await asAdmin(request(server()).patch(`/api/v1/admin/staff/${staff.id}`))
        .send({ email: newEmail })
        .expect(200);

      expect(res.body).toMatchObject({ email: newEmail, status: 'DISABLED' });
      expect((await prisma.user.findUniqueOrThrow({ where: { id: staff.id } })).passwordHash).toBeNull();
      expect(mail.to(newEmail)).toEqual([]);
      await login(newEmail).expect(401);

      expect((await asAdmin(request(server()).post(`/api/v1/admin/staff/${staff.id}/enable`)).expect(200)).body.status).toBe('PENDING');
      await asAdmin(request(server()).post(`/api/v1/admin/staff/${staff.id}/invitations`)).expect(201);
      await setPassword(mail.lastTokenFor(newEmail)).expect(200);
      await login(newEmail).expect(200);
    });

    it('US-1001 AC5: changing the email to one already in use is 409 and changes nothing', async () => {
      const { id, email } = await invitedStaff();
      await asAdmin(request(server()).patch(`/api/v1/admin/staff/${id}`))
        .send({ email: customer.email })
        .expect(409);
      expect((await getStaff(id).expect(200)).body.email).toBe(email);
    });
  });

  describe('disable / enable', () => {
    it('BR-AUTH-06: disabling ends the live session and records a disablement with the reason', async () => {
      const staff = await activeStaff();

      await asAdmin(request(server()).post(`/api/v1/admin/staff/${staff.id}/disable`))
        .send({ reason: 'Nghỉ việc' })
        .expect(200);

      await request(server()).get('/api/v1/me').set('Authorization', `Bearer ${staff.accessToken}`).expect(401);
      await request(server()).post('/api/v1/auth/refresh').set('Cookie', staff.refreshCookie).expect(401);
      expect((await login(staff.email).expect(401)).body.message).toBe('Invalid email or password');
      expect(await prisma.accountDisablement.findMany({ where: { userId: staff.id } })).toEqual([
        expect.objectContaining({ disabledBy: adminId, reason: 'Nghỉ việc' }),
      ]);
      expect(await auditRows(staff.id, 'staff.disable')).toEqual([expect.objectContaining({ reason: 'Nghỉ việc' })]);
    });

    it('US-1001 AC6: disabling a pending account makes its invitation unusable', async () => {
      const { id, token } = await invitedStaff();
      const res = await asAdmin(request(server()).post(`/api/v1/admin/staff/${id}/disable`)).expect(200);
      expect(res.body).toMatchObject({ status: 'DISABLED', invitationStatus: 'EXPIRED' });
      expect((await setPassword(token).expect(400)).body).toMatchObject({ code: 'invalid_link' });
    });

    it('US-1001 AC6: enabling restores ACTIVE when the account has a password; disable/enable are idempotent', async () => {
      const { id, email } = await activeStaff();
      for (let i = 0; i < 2; i++) await asAdmin(request(server()).post(`/api/v1/admin/staff/${id}/disable`)).expect(200);
      for (let i = 0; i < 2; i++) {
        const res = await asAdmin(request(server()).post(`/api/v1/admin/staff/${id}/enable`)).expect(200);
        expect(res.body.status).toBe('ACTIVE');
      }
      await login(email).expect(200);
      expect(await prisma.accountDisablement.count({ where: { userId: id } })).toBe(1);
      expect(await auditRows(id, 'staff.enable')).toHaveLength(1);
    });

    it('US-1001 AC6: enabling an account without a password returns it to PENDING and sends nothing; the admin resends', async () => {
      const { id, email } = await invitedStaff();
      await asAdmin(request(server()).post(`/api/v1/admin/staff/${id}/disable`)).expect(200);

      const res = await asAdmin(request(server()).post(`/api/v1/admin/staff/${id}/enable`)).expect(200);

      expect(res.body.status).toBe('PENDING');
      expect(mail.to(email)).toHaveLength(1);
      await asAdmin(request(server()).post(`/api/v1/admin/staff/${id}/invitations`)).expect(201);
      await setPassword(mail.lastTokenFor(email)).expect(200);
    });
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

  describe('audit rollback', () => {
    async function withAuditFailure(send: () => request.Test, expectedStatus: number) {
      const spy = vi.spyOn(auditLog, 'record').mockRejectedValueOnce(new Error('audit down'));
      try {
        await send().expect(expectedStatus);
      } finally {
        spy.mockRestore();
      }
    }

    it('US-1001 AC5: a failed audit rolls back an email change: same email, password and session, no invitation', async () => {
      const staff = await activeStaff();
      const before = await prisma.user.findUniqueOrThrow({ where: { id: staff.id } });
      const newEmail = uniqueEmail('rollback-move-');

      await withAuditFailure(() => asAdmin(request(server()).patch(`/api/v1/admin/staff/${staff.id}`)).send({ email: newEmail }), 500);

      const after = await prisma.user.findUniqueOrThrow({ where: { id: staff.id } });
      expect(after).toMatchObject({ email: staff.email, status: 'ACTIVE', passwordHash: before.passwordHash, sessionVersion: before.sessionVersion });
      await request(server()).get('/api/v1/me').set('Authorization', `Bearer ${staff.accessToken}`).expect(200);
      expect(mail.to(newEmail)).toEqual([]);
    });

    it('US-1001 AC6: a failed audit rolls back a disable: still ACTIVE, no disablement, session still valid', async () => {
      const staff = await activeStaff();

      await withAuditFailure(() => asAdmin(request(server()).post(`/api/v1/admin/staff/${staff.id}/disable`)).send({ reason: 'x' }), 500);

      expect((await prisma.user.findUniqueOrThrow({ where: { id: staff.id } })).status).toBe('ACTIVE');
      expect(await prisma.accountDisablement.count({ where: { userId: staff.id } })).toBe(0);
      await request(server()).get('/api/v1/me').set('Authorization', `Bearer ${staff.accessToken}`).expect(200);
    });

    it('US-1001 AC6: a failed audit rolls back an enable: still DISABLED', async () => {
      const { id } = await activeStaff();
      await asAdmin(request(server()).post(`/api/v1/admin/staff/${id}/disable`)).expect(200);

      await withAuditFailure(() => asAdmin(request(server()).post(`/api/v1/admin/staff/${id}/enable`)), 500);

      expect((await prisma.user.findUniqueOrThrow({ where: { id } })).status).toBe('DISABLED');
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

  it('BR-AUTH-01: register with an internal account email gets the same response as any taken email', async () => {
    const { email: staffEmail } = await invitedStaff();
    const payload = (email: string) => ({ email, fullName: 'Khach', consent: true, policyVersion, locale: 'vi' });

    const internal = await request(server()).post('/api/v1/auth/register').send(payload(staffEmail));
    const taken = await request(server()).post('/api/v1/auth/register').send(payload(customer.email));

    expect(internal.status).toBe(202);
    expect(internal.status).toBe(taken.status);
    expect(internal.body).toEqual(taken.body);
  });
});
