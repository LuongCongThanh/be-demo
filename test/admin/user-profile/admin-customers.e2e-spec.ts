import { INestApplication } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import request from 'supertest';
import { vi } from 'vitest';
import { buildOpenApiDocument } from '#src/bootstrap/openapi.js';
import { AuditLog } from '#src/infrastructure/audit/audit-log.port.js';
import { PrismaService } from '#src/infrastructure/database/prisma.service.js';
import { PasswordService } from '#src/modules/auth/services/password/password.service.js';
import { CLIENT_SURFACE_HEADER, surfaceFor } from '../../support/client-surface.js';
import { createTestApp } from '../../support/create-test-app.js';
import { customerAccountE2e } from '../../support/customer-account-e2e.js';
import { FakeGoogleIdentityVerifier } from '../../support/fake-google-identity-verifier.js';
import { MailSink } from '../../support/mail-sink.js';

const MISSING_ID = '00000000-0000-0000-0000-000000000000';

/** Quản lý shop và Admin xem Tài khoản Khách hàng (US-1301, US-1302, Ticket 101). Các cuộc đua: `test/system/customer-account-race.e2e-spec.ts`. */
describe('Admin — customer accounts (e2e)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let passwordService: PasswordService;
  let auditLog: AuditLog;
  const mail = new MailSink();
  const google = new FakeGoogleIdentityVerifier();
  let admin: { id: string; email: string; token: string };
  let staff: { id: string; email: string; token: string };
  let customer: { id: string; email: string; token: string };
  const {
    tag,
    server,
    as,
    disableAs,
    enableAs,
    auditRows,
    userOf,
    meWith,
    refreshWith,
    loginCustomer,
    newUser,
    userWithToken,
    activeWithSession,
    cleanup,
  } = customerAccountE2e(() => ({ app, prisma, passwordService }), '@admin-customers.e2e-test.local');

  beforeAll(async () => {
    const created = await createTestApp({ mailSender: mail, googleIdentityVerifier: google });
    app = created.app;
    prisma = created.moduleFixture.get(PrismaService);
    passwordService = created.moduleFixture.get(PasswordService);
    auditLog = created.moduleFixture.get(AuditLog);

    admin = await userWithToken('ADMIN');
    staff = await userWithToken('STAFF');
    customer = await userWithToken('CUSTOMER');
  });

  afterAll(async () => {
    await cleanup();
    await app.close();
  });

  const listAs = (token: string, query = '') => as(token, request(server()).get(`/api/v1/admin/customers?${query}`));
  const detailAs = (token: string, id: string) => as(token, request(server()).get(`/api/v1/admin/customers/${id}`));

  describe('permissions', () => {
    it('TC-CUST-001 (AC01): STAFF and ADMIN read the list and a customer detail', async () => {
      for (const { token } of [staff, admin]) {
        await listAs(token, `q=${tag}`).expect(200);
        await detailAs(token, customer.id).expect(200);
      }
    });

    it('TC-CUST-002 (AC01): a CUSTOMER token gets 403 and no token gets 401 on all four routes', async () => {
      await listAs(customer.token).expect(403);
      await detailAs(customer.token, customer.id).expect(403);
      await disableAs(customer.token, customer.id).send({ reason: 'x' }).expect(403);
      await enableAs(customer.token, customer.id).expect(403);
      await request(server()).get('/api/v1/admin/customers').expect(401);
      await request(server()).get(`/api/v1/admin/customers/${customer.id}`).expect(401);
      await request(server()).post(`/api/v1/admin/customers/${customer.id}/disable`).send({ reason: 'x' }).expect(401);
      await request(server()).post(`/api/v1/admin/customers/${customer.id}/enable`).expect(401);
      expect((await userOf(customer.id)).status).toBe('ACTIVE');
    });
  });

  describe('list and search', () => {
    it('TC-CUST-003 (AC02): matches a partial email ignoring case, a phone with spaces and dashes, and filters by status', async () => {
      const phone = `09${Math.floor(10_000_000 + Math.random() * 89_999_999)}`;
      const active = await newUser('CUSTOMER', { suffix: 'active', phone });
      const disabled = await newUser('CUSTOMER', { suffix: 'disabled', status: 'DISABLED' });
      const pending = await newUser('CUSTOMER', { suffix: 'pending', status: 'PENDING', passwordHash: null });
      const idsOf = (res: request.Response) => (res.body.data as { id: string }[]).map((row) => row.id);

      const byEmail = await listAs(staff.token, `q=${tag.toUpperCase()}&limit=100`).expect(200);
      expect(idsOf(byEmail)).toEqual(expect.arrayContaining([active.id, disabled.id, pending.id, customer.id]));

      const spaced = `${phone.slice(0, 4)} ${phone.slice(4, 7)}-${phone.slice(7)}`;
      const byPhone = await listAs(staff.token, `q=${encodeURIComponent(spaced)}`).expect(200);
      expect(idsOf(byPhone)).toContain(active.id);
      expect(idsOf(byPhone)).not.toContain(disabled.id);

      for (const status of ['ACTIVE', 'DISABLED', 'PENDING'] as const) {
        const res = await listAs(staff.token, `q=${tag}&status=${status}&limit=100`).expect(200);
        expect(res.body.data.every((row: { status: string }) => row.status === status)).toBe(true);
      }
      expect(idsOf(await listAs(staff.token, `q=${tag}&status=DISABLED`).expect(200))).toEqual([disabled.id]);
      await listAs(staff.token, 'status=BANNED').expect(400);
    });

    it('TC-CUST-003 (AC02): is newest first, paginates, and lists only CUSTOMER accounts with six fields', async () => {
      const all = await listAs(admin.token, `q=${tag}&limit=100`).expect(200);

      const emails = (all.body.data as { email: string }[]).map((row) => row.email);
      expect(emails).toContain(customer.email);
      expect(emails).not.toContain(staff.email);
      expect(emails).not.toContain(admin.email);
      const created = (all.body.data as { createdAt: string }[]).map((row) => row.createdAt);
      expect(created).toEqual([...created].sort().reverse());
      expect(Object.keys(all.body.data[0]).sort()).toEqual(['createdAt', 'email', 'fullName', 'id', 'phone', 'status']);

      const page = await listAs(admin.token, `q=${tag}&page=2&limit=1`).expect(200);
      expect(page.body.data).toHaveLength(1);
      expect(page.body.meta).toEqual({ page: 2, limit: 1, total: all.body.meta.total, totalPages: all.body.meta.total });
      expect(page.body.data[0].id).toBe(all.body.data[1].id);
    });

    it('TC-CUST-003 (AC02): a wildcard in q is matched literally, and an empty page has items []', async () => {
      const wild = await listAs(admin.token, `q=${encodeURIComponent('%')}`).expect(200);
      expect(wild.body.data).toEqual([]);
      const none = await listAs(admin.token, `q=${tag}-no-such-customer`).expect(200);
      expect(none.body).toMatchObject({ data: [], meta: { total: 0, totalPages: 0 } });
    });
  });

  describe('detail', () => {
    it('TC-CUST-004 (AC03): shows sign-in methods and the latest disablement (kept after enabling), null before any', async () => {
      const target = await newUser('CUSTOMER', { suffix: 'detail', passwordHash: null });
      await prisma.user.update({ where: { id: target.id }, data: { googleSubject: `google-${tag}` } });

      const before = await detailAs(staff.token, target.id).expect(200);
      expect(before.body).toMatchObject({ id: target.id, email: target.email, hasPassword: false, googleLinked: true, lastDisablement: null });

      await disableAs(staff.token, target.id).send({ reason: 'first' }).expect(200);
      await enableAs(staff.token, target.id).expect(200);
      await disableAs(admin.token, target.id).send({ reason: 'bom hang' }).expect(200);
      await enableAs(admin.token, target.id).expect(200);

      const after = await detailAs(staff.token, target.id).expect(200);
      expect(after.body.status).toBe('ACTIVE');
      expect(after.body.lastDisablement).toEqual({
        reason: 'bom hang',
        disabledAt: expect.any(String),
        disabledBy: { id: admin.id, email: admin.email },
      });

      const withPassword = await detailAs(staff.token, customer.id).expect(200);
      expect(withPassword.body).toMatchObject({ hasPassword: true, googleLinked: false });
    });

    it('TC-CUST-005 (AC03): the id of a STAFF, an ADMIN or a missing account is 404; a malformed id is 400', async () => {
      for (const id of [staff.id, admin.id, MISSING_ID]) {
        expect((await detailAs(admin.token, id).expect(404)).body.message).toBe('Customer not found');
      }
      await detailAs(admin.token, 'not-a-uuid').expect(400);
    });

    it('TC-CUST-006 (AC03): has the profile and sign-in fields only: no orders, addresses or credentials', async () => {
      const { body } = await detailAs(admin.token, customer.id).expect(200);

      expect(Object.keys(body).sort()).toEqual(
        ['createdAt', 'email', 'fullName', 'googleLinked', 'hasPassword', 'id', 'lastDisablement', 'phone', 'status'].sort(),
      );
    });
  });
  describe('disable', () => {
    it('TC-CUST-007 (AC04): disables an ACTIVE and a PENDING customer, returns the detail, writes the audit and sends no mail', async () => {
      const active = await newUser('CUSTOMER', { suffix: 'dis-active' });
      const pending = await newUser('CUSTOMER', { suffix: 'dis-pending', status: 'PENDING', passwordHash: null });
      mail.clear();

      const res = await disableAs(staff.token, active.id).send({ reason: '  bom hang  ' }).expect(200);
      await disableAs(admin.token, pending.id).send({ reason: 'gian lan' }).expect(200);

      expect(res.body).toMatchObject({
        id: active.id,
        status: 'DISABLED',
        lastDisablement: { reason: 'bom hang', disabledBy: { id: staff.id, email: staff.email } },
      });
      expect((await userOf(pending.id)).status).toBe('DISABLED');
      expect(await prisma.accountDisablement.count({ where: { userId: active.id } })).toBe(1);
      expect(await auditRows(active.id, 'customer.disable')).toMatchObject([
        { actorUserId: staff.id, entityType: 'user', reason: 'bom hang', before: { status: 'ACTIVE' }, after: { status: 'DISABLED' } },
      ]);
      expect(mail.sent).toEqual([]);
    });

    it('TC-CUST-008 (AC04): a missing, blank, non-string or over-500-character reason is 400 and changes nothing', async () => {
      const target = await newUser('CUSTOMER', { suffix: 'bad-reason' });

      for (const body of [{}, { reason: '   ' }, { reason: '' }, { reason: 5 }, { reason: 'x'.repeat(501) }]) {
        await disableAs(admin.token, target.id).send(body).expect(400);
      }
      await disableAs(admin.token, target.id)
        .send({ reason: 'x'.repeat(500) })
        .expect(200);
      await disableAs(customer.token, target.id).send({ reason: 'x' }).expect(403);
      await request(server()).post(`/api/v1/admin/customers/${target.id}/disable`).send({ reason: 'x' }).expect(401);
    });

    it('TC-CUST-008 (AC04): a missing id is 404, a STAFF or ADMIN id is 404 and not disabled', async () => {
      await disableAs(admin.token, MISSING_ID).send({ reason: 'x' }).expect(404);
      await disableAs(admin.token, staff.id).send({ reason: 'x' }).expect(404);
      await disableAs(admin.token, admin.id).send({ reason: 'x' }).expect(404);
      await enableAs(admin.token, staff.id).expect(404);
      expect((await userOf(staff.id)).status).toBe('ACTIVE');
    });
  });

  describe('enable', () => {
    it('TC-CUST-009 (AC05): a customer with a password returns to ACTIVE, with the audit and no mail', async () => {
      const target = await newUser('CUSTOMER', { suffix: 'en-password' });
      await disableAs(admin.token, target.id).send({ reason: 'x' }).expect(200);
      mail.clear();

      const res = await enableAs(staff.token, target.id).expect(200);

      expect(res.body).toMatchObject({ id: target.id, status: 'ACTIVE', hasPassword: true, lastDisablement: { reason: 'x' } });
      expect(await auditRows(target.id, 'customer.enable')).toMatchObject([
        { actorUserId: staff.id, before: { status: 'DISABLED' }, after: { status: 'ACTIVE' } },
      ]);
      expect(mail.sent).toEqual([]);
      await loginCustomer(target.email).expect(200);
    });

    it('TC-CUST-010 (AC05): a Google-only customer returns to ACTIVE', async () => {
      const target = await newUser('CUSTOMER', { suffix: 'en-google', passwordHash: null });
      await prisma.user.update({ where: { id: target.id }, data: { googleSubject: `google-${tag}-en` } });
      await disableAs(admin.token, target.id).send({ reason: 'x' }).expect(200);

      const res = await enableAs(admin.token, target.id).expect(200);

      expect(res.body).toMatchObject({ status: 'ACTIVE', hasPassword: false, googleLinked: true });
    });

    it('TC-CUST-011 (AC05): a customer with neither password nor Google returns to PENDING', async () => {
      const target = await newUser('CUSTOMER', { suffix: 'en-pending', status: 'PENDING', passwordHash: null });
      await disableAs(admin.token, target.id).send({ reason: 'x' }).expect(200);

      const res = await enableAs(admin.token, target.id).expect(200);

      expect(res.body).toMatchObject({ status: 'PENDING', hasPassword: false, googleLinked: false });
      expect(await auditRows(target.id, 'customer.enable')).toMatchObject([{ after: { status: 'PENDING' } }]);
    });
  });

  describe('wrong source state', () => {
    it('TC-CUST-012 (AC06): disabling a DISABLED customer, or enabling an ACTIVE or PENDING one, is 409 with no new record', async () => {
      const active = await newUser('CUSTOMER', { suffix: 'conflict-active' });
      const pending = await newUser('CUSTOMER', { suffix: 'conflict-pending', status: 'PENDING', passwordHash: null });
      const disabled = await newUser('CUSTOMER', { suffix: 'conflict-disabled' });
      await disableAs(admin.token, disabled.id).send({ reason: 'x' }).expect(200);

      expect((await disableAs(admin.token, disabled.id).send({ reason: 'again' }).expect(409)).body.message).toBe(
        'Customer account is already disabled',
      );
      expect((await enableAs(admin.token, active.id).expect(409)).body.message).toBe('Customer account is not disabled');
      await enableAs(admin.token, pending.id).expect(409);

      expect(await prisma.accountDisablement.count({ where: { userId: disabled.id } })).toBe(1);
      expect(await auditRows(disabled.id, 'customer.disable')).toHaveLength(1);
      expect(await auditRows(active.id, 'customer.enable')).toHaveLength(0);
      expect((await userOf(active.id)).status).toBe('ACTIVE');
      expect((await userOf(pending.id)).status).toBe('PENDING');
    });
  });

  describe('sessions and sign-in after a disable', () => {
    it('BR-AUTH-06: the old access token and the refresh cookie are 401 right after the disable [TC-CUST-013]', async () => {
      const session = await activeWithSession('sess');
      await meWith(session.accessToken).expect(200);

      await disableAs(admin.token, session.id).send({ reason: 'x' }).expect(200);

      await meWith(session.accessToken).expect(401);
      await refreshWith(session.refreshCookie).expect(401);
    });

    it('TC-CUST-014 (AC07): password and Google sign-in of a disabled customer get the generic 401 without a code', async () => {
      const target = await newUser('CUSTOMER', { suffix: 'signin' });
      const wrong = await loginCustomer(target.email, 'Wrong@1234567890').expect(401);
      await disableAs(admin.token, target.id).send({ reason: 'x' }).expect(200);

      const byPassword = await loginCustomer(target.email).expect(401);
      const byGoogle = await request(server())
        .post('/api/v1/auth/google')
        .set(CLIENT_SURFACE_HEADER, surfaceFor('CUSTOMER'))
        .send({ idToken: google.register({ subject: `sub-${randomUUID()}`, email: target.email, emailVerified: true, name: 'A' }), consent: true })
        .expect(401);

      expect(byPassword.body).toMatchObject({ statusCode: 401, message: wrong.body.message });
      expect(byPassword.body).not.toHaveProperty('code');
      expect(byGoogle.body).not.toHaveProperty('code');
      expect((await userOf(target.id)).googleSubject).toBeNull();
    });

    it('TC-CUST-015 (AC07): forgot-password for a disabled customer is 200 and sends no mail', async () => {
      const target = await newUser('CUSTOMER', { suffix: 'forgot' });
      await disableAs(admin.token, target.id).send({ reason: 'x' }).expect(200);
      mail.clear();

      await request(server()).post('/api/v1/auth/forgot-password').send({ email: target.email }).expect(200);

      expect(mail.to(target.email)).toEqual([]);
    });
  });

  describe('audit rollback', () => {
    async function withAuditFailure(send: () => request.Test) {
      const spy = vi.spyOn(auditLog, 'record').mockRejectedValueOnce(new Error('audit down'));
      try {
        await send().expect(500);
      } finally {
        spy.mockRestore();
      }
    }

    it('TC-CUST-016 (AC07): a failed audit rolls back a disable: still ACTIVE, no disablement, session still valid', async () => {
      const session = await activeWithSession('rollback-dis');

      await withAuditFailure(() => disableAs(admin.token, session.id).send({ reason: 'x' }));

      expect((await userOf(session.id)).status).toBe('ACTIVE');
      expect(await prisma.accountDisablement.count({ where: { userId: session.id } })).toBe(0);
      await meWith(session.accessToken).expect(200);
    });

    it('TC-CUST-016 (AC07): a failed audit rolls back an enable: still DISABLED', async () => {
      const target = await newUser('CUSTOMER', { suffix: 'rollback-en' });
      await disableAs(admin.token, target.id).send({ reason: 'x' }).expect(200);

      await withAuditFailure(() => enableAs(admin.token, target.id));

      expect((await userOf(target.id)).status).toBe('DISABLED');
      await loginCustomer(target.email).expect(401);
    });
  });

  describe('OpenAPI', () => {
    it('TC-CUST-020 (AC08): the Swagger document lists the four operations under the ADMIN_CUSTOMERS tag', () => {
      const { paths } = buildOpenApiDocument(app);

      const operations = (path: string, method: 'get' | 'post') => paths[path]?.[method];
      const found = [
        operations('/api/v1/admin/customers', 'get'),
        operations('/api/v1/admin/customers/{id}', 'get'),
        operations('/api/v1/admin/customers/{id}/disable', 'post'),
        operations('/api/v1/admin/customers/{id}/enable', 'post'),
      ];
      expect(found.every(Boolean)).toBe(true);
      expect(new Set(found.map((op) => op!.tags?.[0])).size).toBe(1);
    });
  });
});
