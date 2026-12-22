import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { PrismaService } from '#src/infrastructure/database/prisma.service.js';
import { createTestApp } from '../../support/create-test-app.js';
import { TestAccounts, type TestAccount } from '../../support/test-accounts.js';

const EMAIL_DOMAIN = '@settings.e2e-test.local';
const DEFAULTS = [
  { key: 'shipping.fallback_fee', value: 30_000 },
  { key: 'shipping.free_threshold', value: 500_000 },
  { key: 'cod.max_order_total', value: 10_000_000 },
];

describe('Settings — Back-office (e2e, Ticket 89)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let accounts: TestAccounts;
  let admin: TestAccount;
  let staff: TestAccount;
  let customer: TestAccount;

  beforeAll(async () => {
    const created = await createTestApp();
    app = created.app;
    prisma = created.moduleFixture.get(PrismaService);
    // Bảng dùng chung: bắt đầu từ giá trị mặc định, trả lại mặc định khi xong để spec checkout không lệch.
    await prisma.setting.deleteMany();
    accounts = new TestAccounts(app, created.moduleFixture, EMAIL_DOMAIN);
    admin = await accounts.create('ADMIN');
    staff = await accounts.create('STAFF');
    customer = await accounts.create('CUSTOMER');
  });

  afterAll(async () => {
    await prisma.setting.deleteMany();
    await accounts.cleanup();
    await app.close();
  });

  const server = () => app.getHttpServer();
  const as = (account: TestAccount) => ({ Authorization: `Bearer ${account.token}` });
  const patch = (key: string, value: unknown, account = admin) =>
    request(server()).patch(`/api/v1/admin/settings/${key}`).set(as(account)).send({ value });

  it('TC-SET-001: an Admin sees the three settings at their defaults, edits one and reads it back', async () => {
    const before = await request(server()).get('/api/v1/admin/settings').set(as(admin)).expect(200);
    expect(before.body).toEqual(DEFAULTS.map((row) => ({ ...row, updatedAt: null, updatedBy: null })));

    const edited = await patch('shipping.free_threshold', 800_000).expect(200);
    expect(edited.body).toMatchObject({ key: 'shipping.free_threshold', value: 800_000, updatedBy: admin.id });
    expect(typeof edited.body.updatedAt).toBe('string');

    const after = await request(server()).get('/api/v1/admin/settings').set(as(admin)).expect(200);
    expect(after.body.find((row: { key: string }) => row.key === 'shipping.free_threshold')).toMatchObject({ value: 800_000, updatedBy: admin.id });
    expect(after.body.find((row: { key: string }) => row.key === 'cod.max_order_total')).toMatchObject({ value: 10_000_000, updatedBy: null });
  });

  it('TC-SET-002: a Staff member or a Customer is refused 403, no token is 401, on every settings route', async () => {
    for (const account of [staff, customer]) {
      await request(server()).get('/api/v1/admin/settings').set(as(account)).expect(403);
      await request(server()).get('/api/v1/admin/settings/history').set(as(account)).expect(403);
      await patch('shipping.fallback_fee', 1, account).expect(403);
    }
    await request(server()).get('/api/v1/admin/settings').expect(401);
    await request(server()).patch('/api/v1/admin/settings/shipping.fallback_fee').send({ value: 1 }).expect(401);
    expect(await prisma.setting.count({ where: { key: 'shipping.fallback_fee' } })).toBe(0);
  });

  it('TC-SET-003: the history shows each edit with the value before and after, the Admin and the time, newest first', async () => {
    await patch('cod.max_order_total', 8_000_000).expect(200);
    await patch('cod.max_order_total', 6_000_000).expect(200);

    const history = await request(server()).get('/api/v1/admin/settings/history?limit=100').set(as(admin)).expect(200);
    const cod = history.body.data.filter((row: { key: string }) => row.key === 'cod.max_order_total');
    expect(cod.map(({ before, after, actorUserId }: Record<string, unknown>) => ({ before, after, actorUserId }))).toEqual([
      { before: 8_000_000, after: 6_000_000, actorUserId: admin.id },
      { before: 10_000_000, after: 8_000_000, actorUserId: admin.id },
    ]);
    expect(Date.parse(cod[0].changedAt)).toBeGreaterThanOrEqual(Date.parse(cod[1].changedAt));
    expect(history.body.meta).toMatchObject({ page: 1, limit: 100 });

    const rows = await prisma.auditLog.findMany({ where: { entityType: 'setting', entityId: 'cod.max_order_total' } });
    expect(rows).toHaveLength(2);
    expect(rows.every((row) => row.action === 'setting.update' && typeof row.requestId === 'string')).toBe(true);
  });

  it('TC-SET-008: another key (hold.minutes, company.name) or a value that is negative, fractional or unsafe is 400 and saves nothing', async () => {
    const count = () => prisma.auditLog.count({ where: { entityType: 'setting' } });
    const auditBefore = await count();

    await patch('hold.minutes', 20).expect(400);
    await patch('company.name', 1).expect(400);
    for (const value of [-1, 1.5, Number.MAX_SAFE_INTEGER + 1, '30000', null]) {
      await patch('shipping.fallback_fee', value).expect(400);
    }
    await patch('shipping.fallback_fee', 0).expect(200);
    await patch('shipping.fallback_fee', Number.MAX_SAFE_INTEGER).expect(200);

    expect(await prisma.setting.count({ where: { key: { in: ['hold.minutes', 'company.name'] } } })).toBe(0);
    expect(await count()).toBe(auditBefore + 2);
  });
});
