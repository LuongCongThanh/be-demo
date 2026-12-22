import { Injectable } from '@nestjs/common';
import type { Paginated } from '#src/common/pagination/paginate.js';
import type { AuditLogFilter, AuditLogRecord } from '#src/modules/administration/audit/models/audit-log.model.js';
import { AuditLogRepository } from '#src/modules/administration/audit/services/contracts/audit-log.repository.js';

/**
 * Audit log back-office (Ticket 89 AC10). Class công khai của feature `audit` trong module: `settings` đọc lịch sử sửa
 * cấu hình qua đây. Đọc không ghi audit.
 */
@Injectable()
export class AuditService {
  constructor(private readonly logs: AuditLogRepository) {}

  list(filter: AuditLogFilter): Promise<Paginated<AuditLogRecord>> {
    return this.logs.findPage(filter);
  }
}
