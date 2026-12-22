import { INestApplication } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { PrismaService } from '#src/infrastructure/database/prisma.service.js';
import { createTestApp } from '../../support/create-test-app.js';
import { TestAccounts, type TestAccount } from '../../support/test-accounts.js';

const EMAIL_DOMAIN = '@me-marketing-consent.e2e-test.local';
const ROUTE = '/api/v1/me/consents/marketing-email';

describe('Me — marketing email choice in account settings (e2e, US-509 AC2, CMP-03)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let accounts: TestAccounts;
  let policyVersion: string;

  beforeAll(async () => {
    const created = await createTestApp();
    app = created.app;
    prisma = created.moduleFixture.get(PrismaService);
    accounts = new TestAccounts(app, created.moduleFixture, EMAIL_DOMAIN);
    policyVersion = created.moduleFixture.get(ConfigService).getOrThrow<string>('PRIVACY_POLICY_VERSION');
  });

  afterAll(async () => {
    // `consents` giữ FK RESTRICT tới `users` (bằng chứng chỉ thêm): xoá bằng chứng của dữ liệu test trước.
    await prisma.consent.deleteMany({ where: { user: { email: { endsWith: EMAIL_DOMAIN } } } });
    await accounts.cleanup();
    await app.close();
  });

  const server = () => app.getHttpServer();
  const read = (account: TestAccount) => request(server()).get(ROUTE).set('Authorization', `Bearer ${account.token}`);
  const change = (account: TestAccount, body: Record<string, unknown>) =>
    request(server()).patch(ROUTE).set('Authorization', `Bearer ${account.token}`).send(body);
  const marketingRows = (userId: string) =>
    prisma.consent.findMany({ where: { userId, purpose: 'MARKETING_EMAIL' }, orderBy: [{ createdAt: 'asc' }, { id: 'asc' }] });

  it('CMP-03, US-509 AC2: a Customer who never chose reads { granted: null, decidedAt: null } [TC-MKT-007]', async () => {
    const customer = await accounts.create('CUSTOMER');

    expect((await read(customer).expect(200)).body).toEqual({ granted: null, decidedAt: null });
  });

  it('CMP-03, US-509 AC2: giving then withdrawing the choice stores two ACCOUNT rows with the configured version; GET reads false [TC-MKT-008]', async () => {
    const customer = await accounts.create('CUSTOMER');

    const given = await change(customer, { granted: true }).expect(200);
    expect(given.body).toEqual({ granted: true, decidedAt: expect.any(String) });
    const withdrawn = await change(customer, { granted: false }).expect(200);

    const rows = await marketingRows(customer.id);
    expect(rows).toEqual([
      expect.objectContaining({ granted: true, policyVersion, channel: 'ACCOUNT', orderId: null }),
      expect.objectContaining({ granted: false, policyVersion, channel: 'ACCOUNT', orderId: null }),
    ]);
    expect(withdrawn.body).toEqual({ granted: false, decidedAt: rows[1].createdAt.toISOString() });
    expect((await read(customer).expect(200)).body).toEqual(withdrawn.body);
  });

  it('CMP-03, US-509 AC2: sending the current value again stores no row and keeps the decision time [TC-MKT-009]', async () => {
    const customer = await accounts.create('CUSTOMER');
    const first = await change(customer, { granted: false }).expect(200);

    const again = await change(customer, { granted: false }).expect(200);

    expect(again.body).toEqual(first.body);
    expect(await marketingRows(customer.id)).toHaveLength(1);
  });

  it.each([
    ['a policyVersion', { granted: true, policyVersion: '2026-12-01' }],
    ['no granted', {}],
    ['a null granted', { granted: null }],
    ['a non-boolean granted', { granted: 'yes' }],
  ])('CMP-03, US-509 AC2: rejects a body with %s with 400 and stores nothing', async (_label, body) => {
    const customer = await accounts.create('CUSTOMER');

    await change(customer, body).expect(400);

    expect(await marketingRows(customer.id)).toEqual([]);
  });

  it('CMP-03, US-509 AC2: no token is 401; a Staff or Admin account is 403 and stores nothing [TC-MKT-010]', async () => {
    await request(server()).get(ROUTE).expect(401);
    await request(server()).patch(ROUTE).send({ granted: true }).expect(401);

    for (const internal of [await accounts.create('STAFF'), await accounts.create('ADMIN')]) {
      await read(internal).expect(403);
      await change(internal, { granted: true }).expect(403);
      expect(await marketingRows(internal.id)).toEqual([]);
    }
  });
});
