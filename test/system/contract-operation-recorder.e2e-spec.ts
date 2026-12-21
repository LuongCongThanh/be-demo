import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { CONTRACT_OPERATIONS_FILE } from '../support/contract-operation-recorder.js';
import { createTestApp } from '../support/create-test-app.js';

// The contract report matches recorded routes against the contract's paths with `{param}` turned into
// `:param`, so the recorder must see the Express route template, not the concrete URL.
describe('Contract operation recorder (e2e)', () => {
  let app: INestApplication;

  beforeAll(async () => {
    ({ app } = await createTestApp());
  });

  afterAll(async () => {
    await app.close();
  });

  const recorded = () =>
    readFileSync(CONTRACT_OPERATIONS_FILE, 'utf8')
      .split('\n')
      .filter(Boolean)
      .map((line) => JSON.parse(line) as { method: string; route: string; status: number });

  it('records the route template with its parameters and the response status', async () => {
    const itemId = randomUUID();
    const res = await request(app.getHttpServer()).patch(`/api/v1/cart/me/items/${itemId}`).send({ quantity: 1 });

    expect(recorded()).toContainEqual({ method: 'patch', route: '/api/v1/cart/me/items/:itemId', status: res.status });
    expect(recorded().some((call) => call.route.includes(itemId))).toBe(false);
  });

  it('skips a request that matches no route', async () => {
    await request(app.getHttpServer()).get(`/api/v1/no-such-route-${randomUUID()}`).expect(404);

    expect(recorded().some((call) => call.route.includes('no-such-route'))).toBe(false);
  });
});
