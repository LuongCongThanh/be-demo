import { INestApplication } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Test } from '@nestjs/testing';
import { Redis } from 'ioredis';
import request from 'supertest';
import { AppModule } from '#src/app.module.js';
import { configureApp } from '#src/bootstrap/configure-app.js';
import { MailSender } from '#src/infrastructure/mail/mail.port.js';
import { RedisRateLimitStore } from '#src/infrastructure/rate-limit/redis-rate-limit.store.js';
import { CLIENT_SURFACE_HEADER, surfaceFor } from '../../support/client-surface.js';
import { clearRateLimitKeys } from '../../support/rate-limit-keys.js';
import { MailSink } from '../../support/mail-sink.js';

// Cổng không có Redis nào nghe: store lỗi ngay khi kết nối (giả lập Redis chết).
const DEAD_REDIS_URL = 'redis://127.0.0.1:1';
const EMAIL_DOMAIN = '@shared-rate-limit.e2e-test.local';

async function createApp(options: { redisUrl?: string } = {}): Promise<INestApplication> {
  let builder = Test.createTestingModule({ imports: [AppModule] })
    .overrideProvider(MailSender)
    .useValue(new MailSink());
  if (options.redisUrl) {
    const url = options.redisUrl;
    builder = builder
      .overrideProvider(RedisRateLimitStore)
      .useFactory({ factory: () => new RedisRateLimitStore({ getOrThrow: () => url } as unknown as ConfigService) });
  }
  const app = (await builder.compile()).createNestApplication();
  configureApp(app);
  await app.init();
  return app;
}

const login = (app: INestApplication, forwardedFor?: string) => {
  const req = request(app.getHttpServer()).post('/api/v1/auth/login').set(CLIENT_SURFACE_HEADER, surfaceFor('CUSTOMER'));
  if (forwardedFor) req.set('X-Forwarded-For', forwardedFor);
  return req.send({ email: `nobody${EMAIL_DOMAIN}`, password: 'wrong-password' });
};

const forgotPassword = (app: INestApplication, body: object) => request(app.getHttpServer()).post('/api/v1/auth/forgot-password').send(body);

describe('Rate limit on a shared Redis store (Ticket 107)', () => {
  let redis: Redis;

  beforeAll(() => {
    redis = new Redis(process.env['REDIS_URL'] ?? 'redis://localhost:6379');
  });

  afterAll(async () => {
    await redis.quit();
  });

  beforeEach(async () => {
    await clearRateLimitKeys(redis);
  });

  describe('RedisRateLimitStore window (same semantics as the in-memory @nestjs/throttler storage)', () => {
    let store: RedisRateLimitStore;
    const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

    beforeAll(async () => {
      store = new RedisRateLimitStore({ getOrThrow: () => process.env['REDIS_URL'] ?? 'redis://localhost:6379' } as unknown as ConfigService);
      await store.onModuleInit();
    });

    afterAll(() => {
      store.onApplicationShutdown();
    });

    it('TC-RL-007: sliding window: a hit only leaves the count when its own ttl has passed', async () => {
      await store.increment('window', 400, 10, 0);
      await sleep(250);
      await store.increment('window', 400, 10, 0);
      await sleep(200);

      // A fixed window opened by the first hit would have reset to 1 here.
      expect((await store.increment('window', 400, 10, 0)).totalHits).toBe(2);
    });

    it('TC-RL-007: over the limit blocks for blockDuration, then counting restarts from zero', async () => {
      expect((await store.increment('block', 60_000, 1, 300)).isBlocked).toBe(false);
      expect((await store.increment('block', 60_000, 1, 300)).isBlocked).toBe(true);
      expect((await store.increment('block', 60_000, 1, 300)).isBlocked).toBe(true);
      await sleep(350);

      expect(await store.increment('block', 60_000, 1, 300)).toMatchObject({ totalHits: 1, isBlocked: false });
    });
  });

  describe('two instances on one Redis', () => {
    let appA: INestApplication;
    let appB: INestApplication;

    beforeAll(async () => {
      [appA, appB] = await Promise.all([createApp(), createApp()]);
    });

    afterAll(async () => {
      await Promise.all([appA.close(), appB.close()]);
    });

    it('TC-RL-001: 5 logins on instance A use up the limit, the 6th on instance B gets 429', async () => {
      for (let i = 0; i < 5; i++) expect((await login(appA)).status).not.toBe(429);

      expect((await login(appB)).status).toBe(429);
    });

    it('TC-RL-002: forgot-password for one email on A, then the same email on B gets 429', async () => {
      const email = `shared${Date.now()}${EMAIL_DOMAIN}`;

      await forgotPassword(appA, { email }).expect(200);
      await forgotPassword(appB, { email }).expect(429);
    });

    it('TC-RL-010: TRUST_PROXY unset ignores X-Forwarded-For: one client cannot dodge the limit by faking it', async () => {
      for (let i = 0; i < 5; i++) expect((await login(appA, `198.51.100.${i}`)).status).not.toBe(429);

      expect((await login(appA, '198.51.100.99')).status).toBe(429);
    });

    it('TC-RL-005: forgot-password without email is not counted per email: 400 twice, never 429', async () => {
      await forgotPassword(appA, {}).expect(400);
      await forgotPassword(appB, {}).expect(400);
    });
  });

  describe('Redis down', () => {
    let app: INestApplication;

    beforeAll(async () => {
      app = await createApp({ redisUrl: DEAD_REDIS_URL });
    });

    afterAll(async () => {
      await app.close();
    });

    it('TC-RL-003: routes with their own limit fail closed with 503', async () => {
      const server = app.getHttpServer();
      const surface = surfaceFor('CUSTOMER');

      await login(app).expect(503);
      await request(server).post('/api/v1/auth/google').set(CLIENT_SURFACE_HEADER, surface).send({ idToken: 'x' }).expect(503);
      await request(server).post('/api/v1/auth/set-password').set(CLIENT_SURFACE_HEADER, surface).send({ token: 'x', password: 'x' }).expect(503);
      await forgotPassword(app, { email: `down${EMAIL_DOMAIN}` }).expect(503);
      // `@Throttle` bằng đúng mức chung vẫn là giới hạn riêng (Q1): register, refresh, đổi mật khẩu.
      await request(server)
        .post('/api/v1/auth/register')
        .send({ email: `down${EMAIL_DOMAIN}` })
        .expect(503);
      await request(server).post('/api/v1/auth/refresh').set(CLIENT_SURFACE_HEADER, surface).expect(503);
      await request(server).put('/api/v1/me/password').send({}).expect(503);
    });

    it('TC-RL-004: a route with only the default limit still answers (fail open)', async () => {
      const res = await request(app.getHttpServer()).get('/api/v1/languages');

      expect(res.status).toBe(200);
    });

    it('TC-RL-006: the app boots and readiness stays 200 (ADR 0008)', async () => {
      await request(app.getHttpServer()).get('/api/v1/health/ready').expect(200);
    });
  });

  describe('TRUST_PROXY', () => {
    let app: INestApplication;

    beforeAll(async () => {
      process.env['TRUST_PROXY'] = '1';
      app = await createApp();
    });

    afterAll(async () => {
      delete process.env['TRUST_PROXY'];
      await app.close();
    });

    it('TC-RL-010: clients behind one proxy are counted by their X-Forwarded-For address', async () => {
      for (let i = 0; i < 5; i++) expect((await login(app, '203.0.113.1')).status).not.toBe(429);

      expect((await login(app, '203.0.113.2')).status).not.toBe(429);
      expect((await login(app, '203.0.113.1')).status).toBe(429);
    });
  });
});
