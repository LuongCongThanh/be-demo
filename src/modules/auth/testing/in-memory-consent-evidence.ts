import { ConsentEvidence, type ConsentEvidenceChannel } from '#src/modules/auth/services/contracts/consent-evidence.port.js';
import type { AuthTestEvents } from '#src/modules/auth/testing/auth-test-fakes.js';

export interface StoredConsentEvidence {
  accountId: string;
  purpose: 'DATA_PROCESSING' | 'MARKETING_EMAIL';
  granted: boolean;
  channel: ConsentEvidenceChannel;
}

/**
 * In-memory consent evidence, the `compliance` side of the Port (testing/strategy.md: fakes implement the Port, no
 * `vi.fn()`). Writes push `consent-<channel>` / `marketing-<granted>-<channel>` into `events`; reads go to `lookups`
 * (not `events`) so ordering asserts stay about writes. `failNextWrite` makes the next write throw.
 */
export class InMemoryConsentEvidence extends ConsentEvidence {
  readonly rows: StoredConsentEvidence[] = [];
  readonly lookups: string[] = [];
  failNextWrite: Error | null = null;

  constructor(private readonly events: AuthTestEvents = []) {
    super();
  }

  seed(row: StoredConsentEvidence): this {
    this.rows.push(row);
    return this;
  }
  marketingOf(accountId: string): StoredConsentEvidence[] {
    return this.rows.filter((r) => r.accountId === accountId && r.purpose === 'MARKETING_EMAIL');
  }

  async hasDataProcessingConsent(accountId: string): Promise<boolean> {
    this.lookups.push(`data-processing ${accountId}`);
    return this.rows.filter((r) => r.accountId === accountId && r.purpose === 'DATA_PROCESSING').at(-1)?.granted === true;
  }
  async recordDataProcessingConsent(accountId: string, channel: ConsentEvidenceChannel): Promise<void> {
    this.write({ accountId, purpose: 'DATA_PROCESSING', granted: true, channel }, `consent-${channel}`);
  }
  async hasMarketingDecision(accountId: string): Promise<boolean> {
    this.lookups.push(`marketing ${accountId}`);
    return this.marketingOf(accountId).length > 0;
  }
  async recordMarketingChoice(accountId: string, granted: boolean, channel: ConsentEvidenceChannel): Promise<void> {
    this.write({ accountId, purpose: 'MARKETING_EMAIL', granted, channel }, `marketing-${granted}-${channel}`);
  }

  private write(row: StoredConsentEvidence, event: string): void {
    const failure = this.failNextWrite;
    this.failNextWrite = null;
    if (failure) throw failure;
    this.rows.push(row);
    this.events.push(event);
  }
}
