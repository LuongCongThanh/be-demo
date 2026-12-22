import { ConsentRepository } from '#src/modules/administration/compliance/services/contracts/consent.repository.js';
import type { ConsentDecision, ConsentPurpose, NewAccountConsent } from '#src/modules/administration/compliance/models/consent.model.js';

export interface StoredConsent extends NewAccountConsent {
  createdAt: Date;
}

/**
 * In-memory `consents` for compliance unit specs (testing/strategy.md: a fake implements the Port, no `vi.fn()`).
 * Rows only grow; each new row gets a later `createdAt`, and reads are computed from the same rows.
 */
export class InMemoryConsentRepository extends ConsentRepository {
  readonly rows: StoredConsent[] = [];
  private clock = Date.parse('2026-12-20T10:00:00Z');

  /** Seeds an earlier decision; returns the stored row. */
  seed(consent: NewAccountConsent): StoredConsent {
    const row = { ...consent, createdAt: new Date((this.clock += 1000)) };
    this.rows.push(row);
    return row;
  }

  async append(consent: NewAccountConsent): Promise<void> {
    this.seed(consent);
  }

  async latestDecision(userId: string, purpose: ConsentPurpose): Promise<boolean | null> {
    return (await this.latestChoice(userId, purpose))?.granted ?? null;
  }

  async latestChoice(userId: string, purpose: ConsentPurpose): Promise<ConsentDecision | null> {
    const latest = this.rows.filter((row) => row.userId === userId && row.purpose === purpose).at(-1);
    return latest ? { granted: latest.granted, decidedAt: latest.createdAt } : null;
  }
}
