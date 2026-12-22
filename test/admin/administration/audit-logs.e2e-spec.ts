import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { PrismaService } from '#src/infrastructure/database/prisma.service.js';
import { createTestApp } from '../../support/create-test-app.js';
import { TestAccounts, type TestAccount } from '../../support/test-accounts.js';

const EMAIL_DOMAIN = '@audit-logs.e2e-test.local';
const ENTITY_TYPE = 'e2e-audit-logs';

describe('Audit logs — Back-office (e2e, Ticket 89)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let accounts: TestAccounts;
  let admin: TestAccount;
  let other: TestAccount;
  let staff: TestAccount;

  beforeAll(async () => {
    const created = await createTestApp();
    app = created.app;
    prisma = created.moduleFixture.get(PrismaService);
    accounts = new TestAccounts(app, created.moduleFixture, EMAIL_DOMAIN);
    admin = await accounts.create('ADMIN');
    other = await accounts.create('ADMIN');
    staff = await accounts.create('STAFF');
    // Dòng có thời điểm cố định để lọc theo khoảng thời gian; `cleanup()` xoá chúng theo actor.
    await prisma.auditLog.createMany({
      data: [
        { actorUserId: admin.id, action: 'e2e.create', entityType: ENTITY_TYPE, entityId: 'a', createdAt: new Date('2026-01-01T00:00:00.000Z') },
        { actorUserId: admin.id, action: 'e2e.update', entityType: ENTITY_TYPE, entityId: 'a', createdAt: new Date('2026-01-02T00:00:00.000Z') },
        { actorUserId: other.id, action: 'e2e.update', entityType: ENTITY_TYPE, entityId: 'b', createdAt: new Date('2026-01-03T00:00:00.000Z') },
      ],
    });
  });

  afterAll(async () => {
    await accounts.cleanup();
    await app.close();
  });

  const server = () => app.getHttpServer();
  const as = (account: TestAccount) => ({ Authorization: `Bearer ${account.token}` });
  const list = (query: Record<string, string>, account = admin) =>
    request(server())
      .get('/api/v1/admin/audit-logs')
      .query({ entityType: ENTITY_TYPE, ...query })
      .set(as(account));
  const ids = (body: { data: { entityId: string; action: string; createdAt: string }[] }) =>
    body.data.map(({ entityId, action, createdAt }) => `${entityId}:${action}:${createdAt.slice(0, 10)}`);

  it('TC-SET-004: an Admin lists rows newest first and filters them by actor, entity and time window', async () => {
    const all = await list({}).expect(200);
    expect(ids(all.body)).toEqual(['b:e2e.update:2026-01-03', 'a:e2e.update:2026-01-02', 'a:e2e.create:2026-01-01']);
    expect(all.body.meta).toEqual({ page: 1, limit: 20, total: 3, totalPages: 1 });
    expect(all.body.data[0]).toMatchObject({ actorUserId: other.id, entityType: ENTITY_TYPE, before: null, after: null });

    expect(ids((await list({ actorUserId: admin.id }).expect(200)).body)).toEqual(['a:e2e.update:2026-01-02', 'a:e2e.create:2026-01-01']);
    expect(ids((await list({ entityId: 'b' }).expect(200)).body)).toEqual(['b:e2e.update:2026-01-03']);
    const window = await list({ from: '2026-01-02T00:00:00.000Z', to: '2026-01-03T00:00:00.000Z' }).expect(200);
    expect(ids(window.body)).toEqual(['a:e2e.update:2026-01-02']);
    const page2 = await list({ limit: '2', page: '2' }).expect(200);
    expect(ids(page2.body)).toEqual(['a:e2e.create:2026-01-01']);
  });

  it('TC-SET-005: reading audit logs adds no audit row', async () => {
    const before = await prisma.auditLog.count();
    await list({}).expect(200);
    await request(server()).get('/api/v1/admin/audit-logs').set(as(admin)).expect(200);
    expect(await prisma.auditLog.count()).toBe(before);
  });

  it('TC-SET-006: a Staff member is refused 403, no token is 401, and bad filters are 400', async () => {
    await list({}, staff).expect(403);
    await request(server()).get('/api/v1/admin/audit-logs').expect(401);
    await list({ actorUserId: 'not-a-uuid' }).expect(400);
    await list({ from: 'yesterday' }).expect(400);
    await list({ limit: '101' }).expect(400);
  });
});
