import { DataAccessLog, type DataAccessEntry } from '#src/infrastructure/data-access-log/data-access-log.port.js';

/** Fake `DataAccessLog` cho unit test (Ticket 116). Gán `failWith` để giả lập lệnh ghi lỗi (AC06). */
export class InMemoryDataAccessLog extends DataAccessLog {
  readonly entries: DataAccessEntry[] = [];
  failWith: Error | null = null;

  async record(entry: DataAccessEntry): Promise<void> {
    if (this.failWith) throw this.failWith;
    this.entries.push(entry);
  }
}
