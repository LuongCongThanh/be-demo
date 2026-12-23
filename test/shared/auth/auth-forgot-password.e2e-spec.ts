import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { PrismaService } from '#src/infrastructure/database/prisma.service.js';
import { createTestUser, type CreateTestUserOptions } from '../../support/create-test-user.js';
import { createTestApp } from '../../support/create-test-app.js';
import { MailSink } from '../../support/mail-sink.js';

const TEST_EMAIL_DOMAIN = '@auth-forgot-password.e2e-test.local';
const GENERIC_BODY = { message: 'If the email exists, a password reset link has been sent.' };

describe('Auth — POST /auth/forgot-password (e2e)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  const mail = new MailSink();

  beforeAll(async () => {
    const created = await createTestApp({ mailSender: mail });
    app = created.app;
    prisma = created.moduleFixture.get(PrismaService);
  });

  afterAll(async () => {
    await app.close();
  });

  beforeEach(async () => {
    mail.clear();
    await prisma.user.deleteMany({ where: { email: { endsWith: TEST_EMAIL_DOMAIN } } });
  });

  function user(emailSuffix: string, overrides: Partial<CreateTestUserOptions> = {}) {
    return createTestUser(prisma, { emailDomain: TEST_EMAIL_DOMAIN, emailSuffix, ...overrides });
  }

  function forgot(email: string) {
    return request(app.getHttpServer()).post('/api/v1/auth/forgot-password').send({ email });
  }

  it('mails each account the link its status allows, always with the same response', async () => {
    const active = await user('active');
    const google = await user('google', { passwordHash: null });
    const staff = await user('staff', { role: 'STAFF' });
    const pending = await user('pending', { status: 'PENDING', passwordHash: null });
    const disabled = await user('disabled', { status: 'DISABLED' });
    const staffPending = await user('staff-pending', { role: 'STAFF', status: 'PENDING', passwordHash: null });
    const unknown = `nobody${Date.now()}${TEST_EMAIL_DOMAIN}`;

    for (const email of [active.email, google.email, staff.email, pending.email, disabled.email, staffPending.email, unknown]) {
      const res = await forgot(email);
      expect(res.status).toBe(200);
      expect(res.body).toEqual(GENERIC_BODY);
    }

    expect(mail.to(active.email).map((m) => m.kind)).toEqual(['password-reset']);
    expect(mail.to(google.email).map((m) => m.kind)).toEqual(['password-reset']);
    expect(mail.to(pending.email).map((m) => m.kind)).toEqual(['activation']);
    expect(mail.to(staff.email)).toEqual([{ kind: 'password-reset', to: staff.email, link: expect.any(String), locale: 'vi' }]);
    for (const silent of [disabled.email, staffPending.email, unknown]) expect(mail.to(silent)).toEqual([]);
  });

  it('points Customers at the Storefront and internal accounts at the CMS', async () => {
    const customer = await user('customer-link');
    const staff = await user('staff-link', { role: 'STAFF' });

    await forgot(customer.email).expect(200);
    await forgot(staff.email).expect(200);

    const [customerLink, staffLink] = [customer.email, staff.email].map((email) => new URL(mail.to(email)[0].link));
    expect(customerLink.pathname).toBe('/set-password');
    expect(staffLink.pathname).toBe('/set-password');
    expect(customerLink.origin).not.toBe(staffLink.origin);
  });

  it('BR-AUTH-04: the mailed reset link sets the new password', async () => {
    const active = await user('reset');
    await forgot(active.email).expect(200);

    await request(app.getHttpServer())
      .post('/api/v1/auth/set-password')
      .send({ token: mail.lastTokenFor(active.email), password: 'NewAbcde@123456789' })
      .expect(200);
  });

  it('BR-AUTH-04: asking twice leaves only the latest link usable', async () => {
    const active = await user('twice');

    await forgot(active.email).expect(200);
    await forgot(active.email).expect(200);

    expect(await prisma.authEmailToken.count({ where: { userId: active.id, usedAt: null, revokedAt: null } })).toBe(1);
  });

  it('returns 400 for an invalid email format', async () => {
    await forgot('not-an-email').expect(400);
  });
});
