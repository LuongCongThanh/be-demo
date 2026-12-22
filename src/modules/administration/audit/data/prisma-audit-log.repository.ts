import { Inject, Injectable } from '@nestjs/common';
import { TransactionHost } from '@nestjs-cls/transactional';
import type { Prisma } from '#src/generated/prisma/client.js';
import { NEWEST_FIRST, paginate, type Paginated } from '#src/common/pagination/paginate.js';
import type { PrismaTransactionHost } from '#src/infrastructure/database/cls-transaction-runner.js';
import type { AuditLogFilter, AuditLogRecord } from '#src/modules/administration/audit/models/audit-log.model.js';
import { AuditLogRepository } from '#src/modules/administration/audit/services/contracts/audit-log.repository.js';

const FIELDS = {
  id: true,
  actorUserId: true,
  action: true,
  entityType: true,
  entityId: true,
  before: true,
  after: true,
  reason: true,
  requestId: true,
  createdAt: true,
} as const;

@Injectable()
export class PrismaAuditLogRepository extends AuditLogRepository {
  constructor(@Inject(TransactionHost) private readonly txHost: PrismaTransactionHost) {
    super();
  }

  findPage({ page, limit, actorUserId, entityType, entityId, from, to }: AuditLogFilter): Promise<Paginated<AuditLogRecord>> {
    const { auditLog } = this.txHost.tx;
    const where: Prisma.AuditLogWhereInput = {
      actorUserId,
      entityType,
      entityId,
      ...(from || to ? { createdAt: { gte: from, lt: to } } : {}),
    };
    return paginate(
      page,
      limit,
      (args) => auditLog.findMany({ where, select: FIELDS, orderBy: [...NEWEST_FIRST], ...args }),
      () => auditLog.count({ where }),
    );
  }
}
