import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { Redis } from 'ioredis';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { AppModule } from '#src/app.module.js';
import { configureApp } from '#src/bootstrap/configure-app.js';
import { recordContractOperations } from '../../support/contract-operation-recorder.js';
import { clearRateLimitKeys } from '../../support/rate-limit-keys.js';

/** Dựng app với throttler thật (`createTestApp` thay guard bằng stub). */
describe('Provinces and wards — rate limiting (e2e)', () => {
  let app: INestApplication;
  const redis = new Redis(process.env['REDIS_URL'] ?? 'redis://localhost:6379');

  beforeAll(async () => {
    const moduleFixture = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleFixture.createNestApplication();
    configureApp(app);
    recordContractOperations(app);
    await app.init();
    await clearRateLimitKeys(redis);
  });

  afterAll(async () => {
    await clearRateLimitKeys(redis);
    await app.close();
    await redis.quit();
  });

  it('BR-ORD-04: one address picker gets 120 ward lists a minute; the 121st is 429 [TC-ADM-006]', async () => {
    const statuses: number[] = [];
    for (let call = 1; call <= 121; call++) {
      statuses.push((await request(app.getHttpServer()).get('/api/v1/provinces/79/wards')).status);
    }
    expect(statuses.slice(0, 120).every((status) => status === 200)).toBe(true);
    expect(statuses[120]).toBe(429);
  });
});
