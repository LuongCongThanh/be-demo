import { Injectable } from '@nestjs/common';
import type { Paginated } from '#src/common/pagination/paginate.js';
import type { DataAccessLogFilter, DataAccessLogRecord } from '#src/modules/administration/compliance/models/data-access-log.model.js';
import { DataAccessLogRepository } from '#src/modules/administration/compliance/services/contracts/data-access-log.repository.js';

/** Admin đọc lịch sử truy cập dữ liệu cá nhân (US-1102, CMP-07, Ticket 116 AC05). Đọc log không ghi log (Q8). */
@Injectable()
export class DataAccessLogService {
  constructor(private readonly logs: DataAccessLogRepository) {}

  list(filter: DataAccessLogFilter): Promise<Paginated<DataAccessLogRecord>> {
    return this.logs.findPage(filter);
  }
}
