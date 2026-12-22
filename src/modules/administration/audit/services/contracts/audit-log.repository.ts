import type { Paginated } from '#src/common/pagination/paginate.js';
import type { AuditLogFilter, AuditLogRecord } from '#src/modules/administration/audit/models/audit-log.model.js';

/** Đọc `audit_logs` (bảng của `administration`, 11-database §4.1); ghi đi qua Port `AuditLog` dùng chung. */
export abstract class AuditLogRepository {
  /** Mới nhất trước, `id` làm tie-breaker. */
  abstract findPage(filter: AuditLogFilter): Promise<Paginated<AuditLogRecord>>;
}
