import { INestApplication } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { AuditLog } from '#src/infrastructure/audit/audit-log.port.js';
import { PrismaService } from '#src/infrastructure/database/prisma.service.js';
import { TransactionRunner } from '#src/infrastructure/database/transaction-runner.port.js';
import { AdminCategoryService } from '#src/modules/catalog/category/services/admin-category.service.js';
import { deleteCategoriesByNamePrefix } from '../support/catalog-fixtures.js';
import { createTestApp } from '../support/create-test-app.js';
import { createTestUser } from '../support/create-test-user.js';

const PREFIX = 'AuditRollbackE2E';
const EMAIL_DOMAIN = '@audit-rollback.e2e-test.local';

class FailAfterAudit extends Error {}

/** ADR 0005, ticket 89: dòng audit nằm trong cùng giao dịch với thao tác nó ghi. */
describe('Audit log shares the business transaction on PostgreSQL (e2e)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let runner: TransactionRunner;
  let audit: AuditLog;
  let categories: AdminCategoryService;
  let actorId: string;

  beforeAll(async () => {
    app = (await createTestApp()).app;
    prisma = app.get(PrismaService);
    runner = app.get(TransactionRunner, { strict: false });
    audit = app.get(AuditLog, { strict: false });
    categories = app.get(AdminCategoryService, { strict: false });
    actorId = (await createTestUser(prisma, { emailDomain: EMAIL_DOMAIN, emailSuffix: 'admin-', role: 'ADMIN' })).id;
  });

  afterAll(async () => {
    try {
      await deleteCategoriesByNamePrefix(prisma, PREFIX);
      await prisma.auditLog.deleteMany({ where: { actorUserId: actorId } });
      await prisma.user.deleteMany({ where: { email: { endsWith: EMAIL_DOMAIN } } });
    } finally {
      await app.close();
    }
  });

  it('TC-AUD-004: a failure after record rolls back both the Category and its audit row', async () => {
    const name = `${PREFIX} ${randomUUID()}`;

    await expect(
      runner.run(async () => {
        await categories.create({ name }, actorId);
        throw new FailAfterAudit('fail after the audit row was written');
      }),
    ).rejects.toBeInstanceOf(FailAfterAudit);

    expect(await prisma.category.count({ where: { name } })).toBe(0);
    expect(await prisma.auditLog.count({ where: { actorUserId: actorId } })).toBe(0);
  });

  it('control: the same call committed keeps exactly one audit row, so the rollback case is not vacuous', async () => {
    const category = await runner.run(() => categories.create({ name: `${PREFIX} ${randomUUID()}` }, actorId));

    expect(await prisma.auditLog.count({ where: { entityId: category.id, action: 'category.create' } })).toBe(1);
  });

  it('the AuditLog port joins a transaction opened by the caller', async () => {
    const entityId = randomUUID();

    await expect(
      runner.run(async () => {
        await audit.record({ actorUserId: actorId, action: 'test.rollback', entityType: 'test', entityId });
        throw new FailAfterAudit('roll back');
      }),
    ).rejects.toBeInstanceOf(FailAfterAudit);

    expect(await prisma.auditLog.count({ where: { entityId } })).toBe(0);
  });
});
