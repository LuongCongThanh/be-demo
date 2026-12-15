import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication } from '@nestjs/common';
import { Redis } from 'ioredis';
import request from 'supertest';
import { AppModule } from '#src/app.module.js';
import { PrismaService } from '#src/infrastructure/database/prisma.service.js';
import { MailSender } from '#src/infrastructure/mail/mail.port.js';
import { PasswordService } from '#src/modules/auth/services/password/password.service.js';
import { configureApp } from '#src/bootstrap/configure-app.js';
import { createTestUser } from '../../support/create-test-user.js';
import { CLIENT_SURFACE_HEADER, surfaceFor } from '../../support/client-surface.js';
import { recordContractOperations } from '../../support/contract-operation-recorder.js';
import { MailSink } from '../../support/mail-sink.js';
import { clearRateLimitKeys } from '../../support/rate-limit-keys.js';

const TEST_EMAIL_DOMAIN = '@auth-rate-limiting.e2e-test.local';
const VALID_PASSWORD = 'Abcde@123456789';

// Unlike every other e2e spec, this file does NOT stub out the throttler
// guards (see test/support/create-test-app.ts) — it exists specifically to
// verify the real 429 behavior from 12-rate-limiting.md.
describe('Auth — rate limiting (e2e)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let passwordService: PasswordService;
  const redis = new Redis(process.env['REDIS_URL'] ?? 'redis://localhost:6379');

  beforeAll(async () => {
    // Chỉ thay SMTP bằng hộp thư giả; throttler giữ nguyên.
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    })
      .overrideProvider(MailSender)
      .useValue(new MailSink())
      .compile();

    app = moduleFixture.createNestApplication();
    configureApp(app);
    recordContractOperations(app);
    await app.init();

    prisma = moduleFixture.get(PrismaService);
    passwordService = moduleFixture.get(PasswordService);
  });

  afterAll(async () => {
    await app.close();
    await redis.quit();
  });

  beforeEach(async () => {
    // Bộ đếm nằm trên Redis (Ticket 107), sống qua các test và các lần chạy: mỗi test bắt đầu từ 0.
    await clearRateLimitKeys(redis);
    await prisma.consent.deleteMany({ where: { user: { email: { endsWith: TEST_EMAIL_DOMAIN } } } });
    await prisma.user.deleteMany({
      where: { email: { endsWith: TEST_EMAIL_DOMAIN } },
    });
  });

  async function createUser(emailSuffix: string) {
    const passwordHash = await passwordService.hash(VALID_PASSWORD);

    return createTestUser(prisma, {
      emailDomain: TEST_EMAIL_DOMAIN,
      emailSuffix,
      passwordHash,
      emailVerifiedAt: new Date(),
    });
  }

  it('blocks the 6th /auth/login request in a minute from the same IP with 429', async () => {
    const user = await createUser('login-throttle');

    const statuses: number[] = [];
    for (let i = 0; i < 6; i++) {
      // Alternates right/wrong password — a legitimate user retrying after a
      // typo must still hit the limit the same as a brute-force attempt; the
      // limit is per-IP, not conditioned on whether the attempt succeeded.
      const res = await request(app.getHttpServer())
        .post('/api/v1/auth/login')
        .set(CLIENT_SURFACE_HEADER, surfaceFor('CUSTOMER'))
        .send({ email: user.email, password: i === 0 ? 'wrong-password' : VALID_PASSWORD });
      statuses.push(res.status);
    }

    expect(statuses.slice(0, 5)).not.toContain(429);
    expect(statuses[5]).toBe(429);
  });

  it('blocks the 2nd /auth/forgot-password request within 60s for the same email with 429', async () => {
    const user = await createUser('forgot-password-throttle');

    await request(app.getHttpServer()).post('/api/v1/auth/forgot-password').send({ email: user.email }).expect(200);

    await request(app.getHttpServer()).post('/api/v1/auth/forgot-password').send({ email: user.email }).expect(429);
  });

  it('does not throttle a different email on /auth/forgot-password (per-email tracking, not per-IP)', async () => {
    const userA = await createUser('email-a');
    const userB = await createUser('email-b');

    await request(app.getHttpServer()).post('/api/v1/auth/forgot-password').send({ email: userA.email }).expect(200);
    await request(app.getHttpServer()).post('/api/v1/auth/forgot-password').send({ email: userB.email }).expect(200);
  });

  it('blocks a 2nd /auth/register within 60s for the same email with 429, but not a different email', async () => {
    const register = (email: string) =>
      request(app.getHttpServer()).post('/api/v1/auth/register').send({ email, fullName: 'Nguyen Van A', consent: true, locale: 'vi' });
    const email = `register-throttle${Date.now()}${TEST_EMAIL_DOMAIN}`;

    await register(email).expect(202);
    await register(email).expect(429);
    await register(`other-${email}`).expect(202);
  });

  it('blocks a 2nd /auth/resend-activation within 60s for the same email with 429', async () => {
    const email = `resend-throttle${Date.now()}${TEST_EMAIL_DOMAIN}`;

    await request(app.getHttpServer()).post('/api/v1/auth/resend-activation').send({ email }).expect(200);
    await request(app.getHttpServer()).post('/api/v1/auth/resend-activation').send({ email }).expect(429);
  });

  // Giới hạn theo IP (20/phút) chặn cả khi mỗi request dùng một email khác, nên không lách được giới hạn theo email.
  // Bộ đếm theo route sống suốt file, nên chỉ kiểm: có 429 trong 21 request, và mọi request trước đó đều qua.
  it.each([
    { route: 'register', ok: 202, body: (email: string) => ({ email, fullName: 'Nguyen Van A', consent: true, locale: 'vi' }) },
    { route: 'resend-activation', ok: 200, body: (email: string) => ({ email }) },
    { route: 'forgot-password', ok: 200, body: (email: string) => ({ email }) },
  ])('limits /auth/$route per IP (20/min) even when every request uses a different email', async ({ route, ok, body }) => {
    const statuses: number[] = [];
    for (let i = 0; i < 21; i++) {
      const email = `ip-${route}-${i}-${Date.now()}${TEST_EMAIL_DOMAIN}`;
      const res = await request(app.getHttpServer()).post(`/api/v1/auth/${route}`).send(body(email));
      statuses.push(res.status);
      if (res.status === 429) break;
    }

    expect(statuses.at(-1)).toBe(429);
    expect(statuses.slice(0, -1).every((status) => status === ok)).toBe(true);
  });

  it('applies the default global limit (20/min/IP) to a route with no route-specific @Throttle(), e.g. GET /me', async () => {
    const statuses: number[] = [];
    for (let i = 0; i < 21; i++) {
      // No Authorization header — each request would 401 on its own merits,
      // but the throttler guard runs first, so the 21st must be 429, not 401.
      const res = await request(app.getHttpServer()).get('/api/v1/me');
      statuses.push(res.status);
    }

    expect(statuses.slice(0, 20)).not.toContain(429);
    expect(statuses[20]).toBe(429);
  });
});
