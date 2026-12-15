import { Injectable } from '@nestjs/common';
import { PersonalDataAccessLog } from '#src/modules/user-profile/services/contracts/personal-data-access-log.port.js';

/** Chưa ghi gì: Ticket 116 thay adapter này bằng bản ghi lịch sử truy cập thật. */
@Injectable()
export class NoopPersonalDataAccessLog extends PersonalDataAccessLog {
  async phoneSearched(): Promise<void> {}
  async detailViewed(): Promise<void> {}
}
