import type { AccountDisablementView } from '#src/modules/auth/models/account-disablement.model.js';
import { AccountDisablementRepository, type NewAccountDisablement } from '#src/modules/auth/services/contracts/account-disablement.repository.js';
import type { InMemoryAccounts } from '#src/modules/auth/testing/auth-test-fakes.js';

export class InMemoryDisablements extends AccountDisablementRepository {
  readonly rows: (NewAccountDisablement & { disabledAt: Date })[] = [];

  /** `accounts` cho `findLatest` tra email người khoá. */
  constructor(private readonly accounts: InMemoryAccounts) {
    super();
  }

  async record(disablement: NewAccountDisablement): Promise<void> {
    this.rows.push({ ...disablement, disabledAt: new Date(this.rows.length * 1000) });
  }

  async findLatest(userId: string): Promise<AccountDisablementView | null> {
    const row = this.rows.findLast((r) => r.userId === userId);
    if (!row) return null;
    const disabledBy = this.accounts.rows.get(row.disabledBy);
    if (!disabledBy) throw new Error(`No account ${row.disabledBy} in the fake`);
    return { reason: row.reason, disabledAt: row.disabledAt, disabledBy: { id: row.disabledBy, email: disabledBy.email } };
  }
}
