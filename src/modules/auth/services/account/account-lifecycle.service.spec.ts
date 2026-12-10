import { describe, expect, it } from 'vitest';
import { ConflictError } from '#src/common/errors/business-errors.js';
import { TransactionRunner } from '#src/infrastructure/database/transaction-runner.port.js';
import { MailSender } from '#src/infrastructure/mail/mail.port.js';
import { AccountLifecycleService } from '#src/modules/auth/services/account/account-lifecycle.service.js';
import { AccountRepository } from '#src/modules/auth/services/contracts/account.repository.js';
import { AccountDisablementRepository, type NewAccountDisablement } from '#src/modules/auth/services/contracts/account-disablement.repository.js';
import { AuthTokenRepository } from '#src/modules/auth/services/contracts/auth-token.repository.js';
import { EmailTokenRepository } from '#src/modules/auth/services/contracts/email-token.repository.js';
import type { Account, AccountStatus, SessionState } from '#src/modules/auth/models/account.model.js';
import type { EmailTokenRecord, EmailTokenType } from '#src/modules/auth/models/email-token.model.js';

const notUsed = (): never => {
  throw new Error('not used by AccountLifecycleService');
};

/** In-memory `users`: enough of the port for the lifecycle use cases; the rest is not reachable from this service. */
class InMemoryAccounts extends AccountRepository {
  readonly rows = new Map<string, Account>();
  private nextId = 1;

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
  async findById(id: string): Promise<Account | null> {
    return this.rows.get(id) ?? null;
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
  findByGoogleSubjectOrEmail = notUsed;
  createGoogleCustomer = notUsed;
  createPendingCustomer = notUsed;
  linkGoogle = notUsed;
  setPasswordFromLink = notUsed;
}

class InMemoryDisablements extends AccountDisablementRepository {
  readonly rows: NewAccountDisablement[] = [];
  async record(disablement: NewAccountDisablement): Promise<void> {
    this.rows.push(disablement);
  }
}

class InMemoryRefreshTokens extends AuthTokenRepository {
  readonly revokedFor: string[] = [];
  async revokeRefreshTokensOf(userIds: string[]): Promise<void> {
    this.revokedFor.push(...userIds);
  }
  createRefreshToken = notUsed;
  findRefreshSession = notUsed;
  claimRefreshToken = notUsed;
  revokeRefreshToken = notUsed;
}

class InMemoryEmailTokens extends EmailTokenRepository {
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

class RecordingMailer extends MailSender {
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

/** Runs the work directly; a thrown error is what the real runner turns into a rollback. */
class PassThroughTransactionRunner extends TransactionRunner {
  async run<T>(work: () => Promise<T>): Promise<T> {
    return work();
  }
}

function setup() {
  const accounts = new InMemoryAccounts();
  const disablements = new InMemoryDisablements();
  const refreshTokens = new InMemoryRefreshTokens();
  const emailTokens = new InMemoryEmailTokens();
  const mailer = new RecordingMailer();
  const service = new AccountLifecycleService(accounts, disablements, refreshTokens, emailTokens, mailer, new PassThroughTransactionRunner());
  return { service, accounts, disablements, refreshTokens, emailTokens, mailer };
}

describe('AccountLifecycleService', () => {
  it('US-1001 AC1: creates an invited Staff account with no password, name or verified email', async () => {
    const h = setup();

    const id = await h.service.createInvitedStaff('s@x.local');

    expect(h.accounts.rows.get(id)).toMatchObject({
      email: 's@x.local',
      role: 'STAFF',
      status: 'PENDING',
      passwordHash: null,
      fullName: null,
      emailVerifiedAt: null,
    });
  });

  it('US-1001 AC1: refuses an email that already belongs to any account (a Customer here) with 409', async () => {
    const h = setup();
    h.accounts.add({ email: 'taken@x.local', role: 'CUSTOMER' });

    await expect(h.service.createInvitedStaff('TAKEN@x.local')).rejects.toBeInstanceOf(ConflictError);
    expect(h.accounts.rows.size).toBe(1);
  });

  it('BR-AUTH-06, US-1001 AC5: changing the email moves the account to PENDING and ends every session and link', async () => {
    const h = setup();
    const staff = h.accounts.add();
    await h.emailTokens.replace(staff.id, 'PASSWORD_RESET', 'reset', new Date(Date.now() + 60_000));

    await expect(h.service.changeStaffEmail(staff.id, 'new@x.local')).resolves.toBe('PENDING');

    expect(h.accounts.rows.get(staff.id)).toMatchObject({
      email: 'new@x.local',
      status: 'PENDING',
      passwordHash: null,
      emailVerifiedAt: null,
      sessionVersion: 1,
    });
    expect(h.refreshTokens.revokedFor).toEqual([staff.id]);
    expect(h.emailTokens.rows[0].revokedAt).not.toBeNull();
  });

  it('US-1001 AC5: changing the email of a DISABLED account keeps it DISABLED', async () => {
    const h = setup();
    const staff = h.accounts.add({ status: 'DISABLED' });

    await expect(h.service.changeStaffEmail(staff.id, 'new@x.local')).resolves.toBe('DISABLED');
    expect(h.accounts.rows.get(staff.id)).toMatchObject({ email: 'new@x.local', status: 'DISABLED', passwordHash: null });
  });

  it('US-1001 AC5: refuses an email owned by another account with 409 and changes nothing', async () => {
    const h = setup();
    const staff = h.accounts.add({ email: 'old@x.local' });
    h.accounts.add({ email: 'taken@x.local', role: 'CUSTOMER' });

    await expect(h.service.changeStaffEmail(staff.id, 'taken@x.local')).rejects.toBeInstanceOf(ConflictError);
    expect(h.accounts.rows.get(staff.id)).toMatchObject({ email: 'old@x.local', passwordHash: 'hash' });
    expect(h.refreshTokens.revokedFor).toEqual([]);
  });

  it('BR-AUTH-06: disabling bumps the session version, revokes refresh tokens and email links, and records a disablement', async () => {
    const h = setup();
    const staff = h.accounts.add({ status: 'PENDING', passwordHash: null });
    await h.emailTokens.replace(staff.id, 'INVITATION', 'invite', new Date(Date.now() + 60_000));

    await h.service.disableAccount({ accountId: staff.id, actorId: 'admin-1', reason: 'left' });

    expect(h.accounts.rows.get(staff.id)).toMatchObject({ status: 'DISABLED', sessionVersion: 1 });
    expect(h.refreshTokens.revokedFor).toEqual([staff.id]);
    expect(h.emailTokens.rows[0].revokedAt).not.toBeNull();
    expect(h.disablements.rows).toEqual([{ userId: staff.id, disabledBy: 'admin-1', reason: 'left' }]);
  });

  it('US-1001 AC6: refuses to disable the Admin account', async () => {
    const h = setup();
    const admin = h.accounts.add({ role: 'ADMIN' });

    await expect(h.service.disableAccount({ accountId: admin.id, actorId: admin.id })).rejects.toBeInstanceOf(ConflictError);
    expect(h.accounts.rows.get(admin.id)?.status).toBe('ACTIVE');
    expect(h.disablements.rows).toEqual([]);
  });

  it.each([
    ['a password', { passwordHash: 'h' }, 'ACTIVE'],
    ['a Google link (Customer)', { role: 'CUSTOMER', passwordHash: null, googleSubject: 'g' }, 'ACTIVE'],
    ['only a Google link (Staff cannot use it)', { role: 'STAFF', passwordHash: null, googleSubject: 'g' }, 'PENDING'],
    ['no way to sign in', { passwordHash: null, googleSubject: null }, 'PENDING'],
  ] as const)('US-1001 AC6: enabling an account with %s makes it %s', async (_label, over, expected) => {
    const h = setup();
    const account = h.accounts.add({ ...over, status: 'DISABLED' });

    await expect(h.service.enableAccount(account.id)).resolves.toBe(expected);
    expect(h.accounts.rows.get(account.id)?.status).toBe(expected);
  });

  it('US-1001 AC3: maps the newest invitation of each account to its view; an account never invited is absent', async () => {
    const h = setup();
    const invited = h.accounts.add({ status: 'PENDING' });
    const legacy = h.accounts.add();
    const expiresAt = new Date(Date.now() + 60_000);
    await h.emailTokens.replace(invited.id, 'INVITATION', 'first', expiresAt);
    await h.emailTokens.replace(invited.id, 'INVITATION', 'second', expiresAt);

    const views = await h.service.invitationsOf([invited.id, legacy.id]);

    expect(views.get(invited.id)).toEqual({ status: 'PENDING', expiresAt });
    expect(views.has(legacy.id)).toBe(false);
  });

  it('US-1001 AC1: delivers the invitation, and logs and swallows a failed send', async () => {
    const h = setup();

    await h.service.deliverInvitation('s@x.local', 'link-1');
    h.mailer.failNext = true;
    await expect(h.service.deliverInvitation('s@x.local', 'link-2')).resolves.toBeUndefined();

    expect(h.mailer.invitations).toEqual([{ to: 's@x.local', link: 'link-1' }]);
  });
});
