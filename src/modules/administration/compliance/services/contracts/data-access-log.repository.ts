import type { Paginated } from '#src/common/pagination/paginate.js';
import type { DataAccessLogFilter, DataAccessLogRecord } from '#src/modules/administration/compliance/models/data-access-log.model.js';

/** Đọc `data_access_logs` (bảng của `compliance`, 11-database §4.11); ghi đi qua Port `DataAccessLog` dùng chung. */
export abstract class DataAccessLogRepository {
  /** Mới nhất trước, `id` làm tie-breaker. */
  abstract findPage(filter: DataAccessLogFilter): Promise<Paginated<DataAccessLogRecord>>;
}
