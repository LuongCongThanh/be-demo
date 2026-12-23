import { INestApplication } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import request from 'supertest';
import { PrismaService } from '#src/infrastructure/database/prisma.service.js';
import { createTestUser } from '../../support/create-test-user.js';
import { createTestApp } from '../../support/create-test-app.js';
import { MailSink } from '../../support/mail-sink.js';

const TEST_EMAIL_DOMAIN = '@auth-register.e2e-test.local';
const REGISTER_BODY = { message: 'Check your email to activate your account.' };
const RESEND_BODY = { message: 'If the email belongs to an account awaiting activation, a new activation link has been sent.' };

function uniqueEmail(prefix: string): string {
  return `${prefix}${Date.now()}${Math.random().toString(36).slice(2)}${TEST_EMAIL_DOMAIN}`;
}

describe('Auth — POST /auth/register and /auth/resend-activation (e2e)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let policyVersion: string;
  const mail = new MailSink();

  beforeAll(async () => {
    const created = await createTestApp({ mailSender: mail });
    app = created.app;
    prisma = created.moduleFixture.get(PrismaService);
    policyVersion = created.moduleFixture.get(ConfigService).getOrThrow<string>('PRIVACY_POLICY_VERSION');
  });

  afterAll(async () => {
    await app.close();
  });

  beforeEach(async () => {
    mail.clear();
    // `consents` giữ FK RESTRICT tới `users` (bằng chứng chỉ thêm): xoá bằng chứng của dữ liệu test trước.
    await prisma.consent.deleteMany({ where: { user: { email: { endsWith: TEST_EMAIL_DOMAIN } } } });
    await prisma.user.deleteMany({ where: { email: { endsWith: TEST_EMAIL_DOMAIN } } });
  });

  function payload(email: string, overrides: Record<string, unknown> = {}) {
    return { email, fullName: 'Nguyen Van A', consent: true, locale: 'en', ...overrides };
  }

  function register(body: Record<string, unknown>) {
    return request(app.getHttpServer()).post('/api/v1/auth/register').send(body);
  }

  function resend(email: string) {
    return request(app.getHttpServer()).post('/api/v1/auth/resend-activation').send({ email });
  }

  it('new email: 202, a PENDING Customer without password/phone, SIGNUP consent with the client version, and an activation mail', async () => {
    const email = uniqueEmail('new');

    const res = await register(payload(email)).expect(202);

    expect(res.body).toEqual(REGISTER_BODY);
    await request(app.getHttpServer()).post('/auth/register').send(payload(email)).expect(404);
    const user = await prisma.user.findUniqueOrThrow({ where: { email } });
    expect(user).toMatchObject({ role: 'CUSTOMER', status: 'PENDING', passwordHash: null, phone: null, emailLocale: 'en', interfaceLocale: 'en' });
    const consents = await prisma.consent.findMany({ where: { userId: user.id } });
    expect(consents).toEqual([
      expect.objectContaining({ purpose: 'DATA_PROCESSING', granted: true, policyVersion, channel: 'SIGNUP', orderId: null, ipHmac: null }),
    ]);
    expect(mail.to(email)).toEqual([{ kind: 'activation', to: email, link: expect.stringContaining('/set-password?token='), locale: 'en' }]);
  });

  it('BR-AUTH-02: the activation link from the mail sets the password and signs in without asking for consent again', async () => {
    const email = uniqueEmail('activate');
    await register(payload(email)).expect(202);

    const res = await request(app.getHttpServer())
      .post('/api/v1/auth/set-password')
      .send({ token: mail.lastTokenFor(email), password: 'Abcde@123456789' })
      .expect(200);

    expect(res.body.user).toMatchObject({ email });
    expect((await prisma.user.findUniqueOrThrow({ where: { email } })).status).toBe('ACTIVE');
    expect(await prisma.consent.count({ where: { user: { email } } })).toBe(1);
  });

  it('gives the same status and body for a new, PENDING, ACTIVE, DISABLED and internal email', async () => {
    const pending = await createTestUser(prisma, { emailDomain: TEST_EMAIL_DOMAIN, emailSuffix: 'pending', status: 'PENDING', passwordHash: null });
    const active = await createTestUser(prisma, { emailDomain: TEST_EMAIL_DOMAIN, emailSuffix: 'active' });
    const disabled = await createTestUser(prisma, { emailDomain: TEST_EMAIL_DOMAIN, emailSuffix: 'disabled', status: 'DISABLED' });
    const staff = await createTestUser(prisma, { emailDomain: TEST_EMAIL_DOMAIN, emailSuffix: 'staff', role: 'STAFF' });
    const emails = [uniqueEmail('fresh'), pending.email, active.email, disabled.email, staff.email];

    const responses = await Promise.all(emails.map((email) => register(payload(email))));

    for (const res of responses) {
      expect(res.status).toBe(202);
      expect(res.body).toEqual(REGISTER_BODY);
    }
    expect(mail.to(pending.email).map((m) => m.kind)).toEqual(['activation']);
    for (const user of [active, disabled]) {
      expect(mail.to(user.email)).toEqual([
        { kind: 'signup-attempt', to: user.email, link: expect.stringMatching(/\/forgot-password$/), locale: 'vi' },
      ]);
    }
    expect(mail.to(staff.email).map((m) => m.kind)).toEqual(['signup-attempt']);
  });

  it('BR-AUTH-11: re-registering a PENDING Customer only replaces the link: no profile, language or consent change', async () => {
    const email = uniqueEmail('again');
    await register(payload(email)).expect(202);
    const firstToken = mail.lastTokenFor(email);

    await register(payload(email, { fullName: 'Someone Else', locale: 'vi' })).expect(202);

    const user = await prisma.user.findUniqueOrThrow({ where: { email } });
    expect(user).toMatchObject({ fullName: 'Nguyen Van A', emailLocale: 'en' });
    expect(await prisma.consent.count({ where: { userId: user.id } })).toBe(1);
    expect(mail.lastTokenFor(email)).not.toBe(firstToken);
    expect(await prisma.authEmailToken.count({ where: { userId: user.id, usedAt: null, revokedAt: null } })).toBe(1);
  });

  it('two concurrent registrations of one email both get 202 and create one account and one consent', async () => {
    const email = uniqueEmail('race');

    const responses = await Promise.all([register(payload(email)), register(payload(email))]);

    expect(responses.map((r) => r.status)).toEqual([202, 202]);
    expect(responses.map((r) => r.body)).toEqual([REGISTER_BODY, REGISTER_BODY]);
    expect(await prisma.user.count({ where: { email } })).toBe(1);
    expect(await prisma.consent.count({ where: { user: { email } } })).toBe(1);
    expect(await prisma.authEmailToken.count({ where: { user: { email }, usedAt: null, revokedAt: null } })).toBe(1);
  });

  it.each([['consent=false', { consent: false }]])(
    'rejects %s with 400 consent_required, the same for new and existing emails, without side effects',
    async (_label, overrides) => {
      const existing = await createTestUser(prisma, { emailDomain: TEST_EMAIL_DOMAIN, emailSuffix: 'existing' });
      const fresh = uniqueEmail('no-consent');

      const responses = [await register(payload(fresh, overrides)), await register(payload(existing.email, overrides))];

      for (const res of responses) {
        expect(res.status).toBe(400);
        expect(res.body).toMatchObject({ code: 'consent_required', message: responses[0].body.message });
      }
      expect(await prisma.user.count({ where: { email: fresh } })).toBe(0);
      expect(mail.sent).toEqual([]);
    },
  );

  it.each([
    ['a password (no longer accepted)', { password: 'Abcde@123456789' }],
    ['a phone (no longer accepted)', { phone: '0912345678' }],
    ['no fullName', { fullName: undefined }],
    ['no consent field', { consent: undefined }],
    ['a policyVersion (no longer accepted)', { policyVersion: '2026-12-01' }],
    ['an unsupported locale', { locale: 'fr' }],
    ['a malformed email', { email: 'not-an-email' }],
  ])('rejects a body with %s with 400 and sends nothing', async (_label, overrides) => {
    await register(payload(uniqueEmail('invalid'), overrides)).expect(400);

    expect(mail.sent).toEqual([]);
  });

  describe('the marketing email choice (CMP-03, US-509 AC1)', () => {
    const marketingOf = (email: string) => prisma.consent.findMany({ where: { user: { email }, purpose: 'MARKETING_EMAIL' } });

    it('CMP-03, US-509 AC1: marketingConsent=true is stored as its own MARKETING_EMAIL row next to the data-processing consent [TC-MKT-001]', async () => {
      const email = uniqueEmail('mkt-yes');

      const res = await register(payload(email, { marketingConsent: true })).expect(202);

      expect(res.body).toEqual(REGISTER_BODY);
      const consents = await prisma.consent.findMany({ where: { user: { email } }, orderBy: { purpose: 'asc' } });
      expect(consents).toEqual([
        expect.objectContaining({ purpose: 'DATA_PROCESSING', granted: true, channel: 'SIGNUP' }),
        expect.objectContaining({ purpose: 'MARKETING_EMAIL', granted: true, channel: 'SIGNUP', orderId: null }),
      ]);
    });

    it('CMP-03, US-509 AC1: without the field, or for an email that already has an account, stores no marketing row and keeps the 202 [TC-MKT-002]', async () => {
      const fresh = uniqueEmail('mkt-none');
      const pending = await createTestUser(prisma, {
        emailDomain: TEST_EMAIL_DOMAIN,
        emailSuffix: 'mkt-pending',
        status: 'PENDING',
        passwordHash: null,
      });
      const active = await createTestUser(prisma, { emailDomain: TEST_EMAIL_DOMAIN, emailSuffix: 'mkt-active' });

      await register(payload(fresh)).expect(202);
      for (const user of [pending, active]) {
        expect((await register(payload(user.email, { marketingConsent: true })).expect(202)).body).toEqual(REGISTER_BODY);
      }

      expect(await prisma.user.count({ where: { email: fresh } })).toBe(1);
      for (const email of [fresh, pending.email, active.email]) expect(await marketingOf(email)).toEqual([]);
    });

    it.each([
      ['a policyVersion next to the choice', { marketingConsent: true, policyVersion: '2026-12-01' }],
      ['a null choice', { marketingConsent: null }],
      ['a non-boolean choice', { marketingConsent: 'yes' }],
    ])('CMP-03, US-509 AC1: rejects %s with 400 and creates no account or consent [TC-MKT-005]', async (_label, overrides) => {
      const email = uniqueEmail('mkt-invalid');

      await register(payload(email, overrides)).expect(400);

      expect(await prisma.user.count({ where: { email } })).toBe(0);
      expect(mail.sent).toEqual([]);
    });

    it('CMP-03, US-509 AC1: marketingConsent=false is stored as a refusal with the configured PRIVACY_POLICY_VERSION [TC-MKT-006]', async () => {
      const email = uniqueEmail('mkt-no');

      await register(payload(email, { marketingConsent: false })).expect(202);

      expect(await marketingOf(email)).toEqual([expect.objectContaining({ granted: false, policyVersion, channel: 'SIGNUP' })]);
    });
  });

  it('BR-AUTH-11: resend-activation mails a new link only to a PENDING Customer, with the same response for every email', async () => {
    const email = uniqueEmail('resend');
    await register(payload(email)).expect(202);
    const active = await createTestUser(prisma, { emailDomain: TEST_EMAIL_DOMAIN, emailSuffix: 'resend-active' });
    mail.clear();

    const responses = [await resend(email), await resend(active.email), await resend(uniqueEmail('nobody'))];

    for (const res of responses) {
      expect(res.status).toBe(200);
      expect(res.body).toEqual(RESEND_BODY);
    }
    expect(mail.sent.map((m) => [m.kind, m.to, m.locale])).toEqual([['activation', email, 'en']]);
    expect(await prisma.consent.count({ where: { user: { email } } })).toBe(1);
  });
});
