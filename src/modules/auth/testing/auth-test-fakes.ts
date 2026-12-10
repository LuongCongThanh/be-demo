import { TransactionRunner } from '#src/infrastructure/database/transaction-runner.port.js';
import { MailSender } from '#src/infrastructure/mail/mail.port.js';
import { AccountRepository } from '#src/modules/auth/services/contracts/account.repository.js';
import { AccountDisablementRepository, type NewAccountDisablement } from '#src/modules/auth/services/contracts/account-disablement.repository.js';
import { AuthTokenRepository } from '#src/modules/auth/services/contracts/auth-token.repository.js';
import { EmailTokenRepository } from '#src/modules/auth/services/contracts/email-token.repository.js';
import { PasswordService } from '#src/modules/auth/services/password/password.service.js';
import type { Account, AccountStatus, SessionState } from '#src/modules/auth/models/account.model.js';
import type { RefreshClaim, RefreshSession } from '#src/modules/auth/models/auth-token.model.js';
import type { EmailTokenRecord, EmailTokenType } from '#src/modules/auth/models/email-token.model.js';

/** In-memory ports for auth unit specs (testing/strategy.md: fakes implement the Port, no `vi.fn()` objects). */

const notUsed = (): never => {
  throw new Error('not used by the service under test');
};

/** Ordered record of what happened, so a spec can assert lock → write → commit → mail ordering. */
export type AuthTestEvents = string[];

/** In-memory `users`; a method the specs never reach throws. */
export class InMemoryAccounts extends AccountRepository {
  readonly rows = new Map<string, Account>();
  private nextId = 1;

  constructor(private readonly events: AuthTestEvents = []) {
    super();
  }

  add(over: Partial<Account> = {}): Account {
    const account: Account = {
      id: `u${this.nextId++}`,
      email: `user${this.nextId}@x.local`,
      passwordHash: 'hash',
      fullName: null,
      phone: null,
      role: 'STAFF',
      status: 'ACTIVE',
      sessionVersion: 0,
      emailVerifiedAt: new Date(0),
      interfaceLocale: 'vi',
      emailLocale: 'vi',
      googleSubject: null,
      ...over,
    };
    this.rows.set(account.id, account);
    return account;
  }

  async findByEmail(email: string): Promise<Account | null> {
    return [...this.rows.values()].find((a) => a.email.toLowerCase() === email.toLowerCase()) ?? null;
  }
  async getById(id: string): Promise<Account> {
    const account = this.rows.get(id);
    if (!account) throw new Error(`no account ${id}`);
    return account;
  }
  async findById(id: string, options?: { lockForUpdate?: boolean }): Promise<Account | null> {
    if (options?.lockForUpdate) this.events.push(`lock ${id}`);
    const account = this.rows.get(id);
    return account ? { ...account } : null;
  }
  async findSessionState(id: string): Promise<SessionState | null> {
    const a = this.rows.get(id);
    return a ? { sessionVersion: a.sessionVersion, role: a.role, status: a.status } : null;
  }
  async createInvitedStaff(email: string): Promise<string> {
    return this.add({ email, passwordHash: null, status: 'PENDING', emailVerifiedAt: null }).id;
  }
  async changeEmail(id: string, email: string, status: AccountStatus): Promise<void> {
    const a = await this.getById(id);
    Object.assign(a, { email, status, passwordHash: null, emailVerifiedAt: null, sessionVersion: a.sessionVersion + 1 });
  }
  async updateStatus(id: string, status: AccountStatus): Promise<void> {
    const a = await this.getById(id);
    Object.assign(a, { status, sessionVersion: status === 'ACTIVE' ? a.sessionVersion : a.sessionVersion + 1 });
  }
  async changePassword(id: string, passwordHash: string): Promise<Account> {
    const a = await this.getById(id);
    Object.assign(a, { passwordHash, sessionVersion: a.sessionVersion + 1 });
    this.events.push(`change password ${id}`);
    return { ...a };
  }
  async bumpSessionVersion(id: string): Promise<void> {
    const a = await this.getById(id);
    a.sessionVersion += 1;
  }
  findByGoogleSubjectOrEmail = notUsed;
  createGoogleCustomer = notUsed;
  createPendingCustomer = notUsed;
  linkGoogle = notUsed;
  setPasswordFromLink = notUsed;
}

export class InMemoryDisablements extends AccountDisablementRepository {
  readonly rows: NewAccountDisablement[] = [];
  async record(disablement: NewAccountDisablement): Promise<void> {
    this.rows.push(disablement);
  }
}

interface StoredRefreshToken {
  id: string;
  userId: string;
  tokenHash: string;
  expiresAt: Date;
  revokedAt: Date | null;
  rotatedAt: Date | null;
}

/** In-memory `refresh_tokens`; `usableOf` answers "which sessions still work" without looking at hashes. */
export class InMemoryRefreshTokens extends AuthTokenRepository {
  readonly rows: StoredRefreshToken[] = [];
  readonly revokedFor: string[] = [];

  constructor(private readonly events: AuthTestEvents = []) {
    super();
  }

  add(userId: string): StoredRefreshToken {
    const row = {
      id: `rt${this.rows.length + 1}`,
      userId,
      tokenHash: `h${this.rows.length + 1}`,
      expiresAt: new Date(Date.now() + 60_000),
      revokedAt: null,
      rotatedAt: null,
    };
    this.rows.push(row);
    return row;
  }
  usableOf(userId: string): StoredRefreshToken[] {
    return this.rows.filter((t) => t.userId === userId && !t.revokedAt);
  }

  async createRefreshToken(userId: string, tokenHash: string, expiresAt: Date): Promise<void> {
    this.rows.push({ id: `rt${this.rows.length + 1}`, userId, tokenHash, expiresAt, revokedAt: null, rotatedAt: null });
    this.events.push(`issue refresh ${userId}`);
  }
  async revokeRefreshTokensOf(userIds: string[]): Promise<void> {
    this.revokedFor.push(...userIds);
    for (const t of this.rows) if (userIds.includes(t.userId) && !t.revokedAt) t.revokedAt = new Date();
    this.events.push(`revoke refresh ${userIds.join(',')}`);
  }
  async claimRefreshToken(id: string): Promise<RefreshClaim> {
    const row = this.rows.find((t) => t.id === id);
    if (row && !row.revokedAt) {
      row.revokedAt = row.rotatedAt = new Date();
      return 'claimed';
    }
    return row?.rotatedAt ? 'rotated' : 'revoked';
  }
  findRefreshSession = notUsed as (tokenHash: string) => Promise<RefreshSession | null>;
  revokeRefreshToken = notUsed;
}

export class InMemoryEmailTokens extends EmailTokenRepository {
  readonly rows: (EmailTokenRecord & { tokenHash: string; createdAt: number })[] = [];
  private clock = 0;

  async replace(userId: string, type: EmailTokenType, tokenHash: string, expiresAt: Date): Promise<void> {
    await this.revokeUsable(userId, type);
    this.rows.push({ id: tokenHash, userId, type, tokenHash, expiresAt, usedAt: null, revokedAt: null, createdAt: this.clock++ });
  }
  async revokeUsable(userId: string, type: EmailTokenType): Promise<void> {
    for (const t of this.usable(userId)) if (t.type === type) t.revokedAt = new Date();
  }
  async revokeAllUsable(userId: string): Promise<void> {
    for (const t of this.usable(userId)) t.revokedAt = new Date();
  }
  async findByHash(tokenHash: string): Promise<EmailTokenRecord | null> {
    return this.rows.find((t) => t.tokenHash === tokenHash) ?? null;
  }
  async findLatestOfType(userIds: string[], type: EmailTokenType): Promise<EmailTokenRecord[]> {
    return userIds.flatMap((userId) => {
      const mine = this.rows.filter((t) => t.userId === userId && t.type === type);
      return mine.length ? [mine.reduce((a, b) => (b.createdAt > a.createdAt ? b : a))] : [];
    });
  }
  async consume(token: Pick<EmailTokenRecord, 'id'>): Promise<boolean> {
    const row = this.rows.find((t) => t.id === token.id && !t.usedAt && !t.revokedAt);
    if (row) row.usedAt = new Date();
    return !!row;
  }
  private usable(userId: string) {
    return this.rows.filter((t) => t.userId === userId && !t.usedAt && !t.revokedAt);
  }
}

export class RecordingMailer extends MailSender {
  readonly invitations: { to: string; link: string }[] = [];
  failNext = false;
  async sendStaffInvitation(to: string, link: string): Promise<void> {
    if (this.failNext) throw new Error('smtp down');
    this.invitations.push({ to, link });
  }
  sendActivationLink = notUsed;
  sendPasswordResetLink = notUsed;
  sendSignupAttempt = notUsed;
}

/** Hashes are `plain:<password>`: argon2 is slow and its correctness is covered by `password.service.spec.ts`. */
export class PlainPasswords extends PasswordService {
  override async hash(rawPassword: string): Promise<string> {
    return `plain:${rawPassword}`;
  }
  override async verify(passwordHash: string, rawPassword: string): Promise<boolean> {
    return passwordHash === `plain:${rawPassword}`;
  }
}

/** Runs the work directly; a thrown error is what the real runner turns into a rollback. Records begin/commit. */
export class PassThroughTransactionRunner extends TransactionRunner {
  constructor(private readonly events: AuthTestEvents = []) {
    super();
  }
  async run<T>(work: () => Promise<T>): Promise<T> {
    this.events.push('begin');
    const result = await work();
    this.events.push('commit');
    return result;
  }
}
