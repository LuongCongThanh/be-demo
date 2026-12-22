import { AuditLog, type AuditEntry } from '#src/infrastructure/audit/audit-log.port.js';
import { TransactionRunner } from '#src/infrastructure/database/transaction-runner.port.js';

/**
 * Fake `AuditLog` cho unit test của service ghi back-office (ticket 89). Ghi ngoài giao dịch thì ném lỗi, để test
 * bắt được chỗ quên bọc `TransactionRunner.run()`. `inTransaction` mặc định đọc `runner` đi kèm; test dùng
 * `fakeTransactionContext` thì gán `() => txHost.isTransactionActive()`.
 */
export class InMemoryAuditLog extends AuditLog {
  readonly entries: AuditEntry[] = [];
  readonly runner = new AuditTestRunner(this);
  inTransaction: () => boolean = () => this.runner.depth > 0;

  async record(entry: AuditEntry): Promise<void> {
    if (!this.inTransaction()) throw new Error(`AuditLog.record(${entry.action}) called outside a transaction`);
    this.entries.push(entry);
  }

  actions(): string[] {
    return this.entries.map(({ action }) => action);
  }
}

/** Runner giả đi kèm: lần chạy ngoài cùng ném lỗi thì bỏ các dòng audit đã ghi trong lần đó, như rollback thật. */
export class AuditTestRunner extends TransactionRunner {
  depth = 0;

  constructor(private readonly audit: InMemoryAuditLog) {
    super();
  }

  async run<T>(work: () => Promise<T>): Promise<T> {
    if (this.depth > 0) return work();
    const mark = this.audit.entries.length;
    this.depth += 1;
    try {
      return await work();
    } catch (error) {
      this.audit.entries.splice(mark);
      throw error;
    } finally {
      this.depth -= 1;
    }
  }
}
