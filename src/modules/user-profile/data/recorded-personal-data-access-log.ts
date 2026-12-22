import { Injectable } from '@nestjs/common';
import { DataAccessLog } from '#src/infrastructure/data-access-log/data-access-log.port.js';
import { PersonalDataAccessLog } from '#src/modules/user-profile/services/contracts/personal-data-access-log.port.js';

/** Ghi lượt xem vào lịch sử truy cập dùng chung (`data_access_logs`, Ticket 116); thay adapter no-op của Ticket 101. */
@Injectable()
export class RecordedPersonalDataAccessLog extends PersonalDataAccessLog {
  constructor(private readonly log: DataAccessLog) {
    super();
  }

  phoneSearched({ actorUserId, phone }: { actorUserId: string; phone: string }): Promise<void> {
    return this.log.record({ action: 'SEARCH_BY_PHONE', staffUserId: actorUserId, phone });
  }

  detailViewed({ actorUserId, customerId }: { actorUserId: string; customerId: string }): Promise<void> {
    return this.log.record({ action: 'VIEW_CUSTOMER', staffUserId: actorUserId, subjectUserId: customerId });
  }
}
