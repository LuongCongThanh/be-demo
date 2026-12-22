import { Inject, Injectable } from '@nestjs/common';
import { TransactionHost } from '@nestjs-cls/transactional';
import type { Prisma } from '#src/generated/prisma/client.js';
import { NEWEST_FIRST, paginate, type Paginated } from '#src/common/pagination/paginate.js';
import type { PrismaTransactionHost } from '#src/infrastructure/database/cls-transaction-runner.js';
import type { DataAccessLogFilter, DataAccessLogRecord } from '#src/modules/administration/compliance/models/data-access-log.model.js';
import { DataAccessLogRepository } from '#src/modules/administration/compliance/services/contracts/data-access-log.repository.js';

/** Chỉ chọn cột Admin được đọc: không có `query_hmac`, `ip_hmac` (Q8). */
const FIELDS = { id: true, staffUserId: true, action: true, subjectUserId: true, orderId: true, createdAt: true } as const;

@Injectable()
export class PrismaDataAccessLogRepository extends DataAccessLogRepository {
  constructor(@Inject(TransactionHost) private readonly txHost: PrismaTransactionHost) {
    super();
  }

  findPage({ page, limit, staffUserId, action, subjectUserId, orderId, from, to }: DataAccessLogFilter): Promise<Paginated<DataAccessLogRecord>> {
    const { dataAccessLog } = this.txHost.tx;
    const where: Prisma.DataAccessLogWhereInput = {
      staffUserId,
      action,
      subjectUserId,
      orderId,
      ...(from || to ? { createdAt: { gte: from, lt: to } } : {}),
    };
    return paginate(
      page,
      limit,
      (args) => dataAccessLog.findMany({ where, select: FIELDS, orderBy: [...NEWEST_FIRST], ...args }),
      () => dataAccessLog.count({ where }),
    );
  }
}
