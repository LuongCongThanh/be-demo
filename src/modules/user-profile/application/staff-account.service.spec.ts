import { describe, expect, it } from 'vitest';
import { ConflictError, NotFoundError } from '#src/common/errors/business-errors.js';
import type { Paginated } from '#src/common/pagination/paginate.js';
import { AuditLog, type AuditEntry } from '#src/infrastructure/audit/audit-log.port.js';
import { TransactionRunner } from '#src/infrastructure/database/transaction-runner.port.js';
import type { AccountStatus, AuthService, DisableAccountInput, EmailTokenType, InvitationView } from '#src/modules/auth/services/auth.service.js';
import { StaffAccountRepository } from '#src/modules/user-profile/application/ports/staff-account.repository.js';
import { StaffAccountService } from '#src/modules/user-profile/application/staff-account.service.js';
import type { StaffAccount } from '#src/modules/user-profile/domain/staff-account.model.js';

// ---- In-memory fakes (testing/strategy.md: unit application tests fake the Ports, never vi.fn()) ----

/** One log for the whole fake world, so tests can assert the order of commit, audit and mail. */
type Events = string[];

/** `users` rows that are Staff; any other id is absent, as the real `role: STAFF` filter makes it. */
class InMemoryStaffAccounts extends StaffAccountRepository {
  readonly rows = new Map<string, StaffAccount>();
  readonly lockedIds: string[] = [];
  private nextId = 1;

  add(over: Partial<StaffAccount> = {}): StaffAccount {
    const row: StaffAccount = {
      id: `s${this.nextId}`,
      email: `staff${this.nextId++}@x.local`,
      fullName: 'Nhan Vien',
      status: 'ACTIVE',
      createdAt: new Date(0),
      updatedAt: new Date(0),
      ...over,
    };
    this.rows.set(row.id, row);
    return row;
  }

  async findStaffPage(page: number, limit: number): Promise<Paginated<StaffAccount>> {
    const all = [...this.rows.values()];
    const data = all.slice((page - 1) * limit, page * limit);
    return { data: data.map((r) => ({ ...r })), meta: { page, limit, total: all.length, totalPages: Math.ceil(all.length / limit) } };
  }

  async findStaff(id: string, options?: { lockForUpdate?: boolean }): Promise<StaffAccount | null> {
    if (options?.lockForUpdate) this.lockedIds.push(id);
    const row = this.rows.get(id);
    return row ? { ...row } : null;
  }

  async updateName(id: string, fullName: string): Promise<StaffAccount> {
    const row = this.rows.get(id)!;
    row.fullName = fullName;
    return { ...row };
  }
}

class InMemoryAuditLog extends AuditLog {
  readonly entries: AuditEntry[] = [];
  failNext = false;
  constructor(private readonly events: Events) {
    super();
  }
  async record(entry: AuditEntry): Promise<void> {
    if (this.failNext) throw new Error('audit down');
    this.entries.push(entry);
    this.events.push('audit');
  }
}

/** Runs the work directly and logs the commit only when it returns; a throw is the real runner's rollback. */
class PassThroughTransactionRunner extends TransactionRunner {
  constructor(private readonly events: Events) {
    super();
  }
  async run<T>(work: () => Promise<T>): Promise<T> {
    const result = await work();
    this.events.push('commit');
    return result;
  }
}

/**
 * Stand-in for `AuthService`, the auth module's public class (not a Port of this module): applies the account side
 * of each call to the same in-memory rows and records what it was asked to do.
 */
class FakeAuth {
  readonly issuedLinks: { accountId: string; type: EmailTokenType }[] = [];
  readonly delivered: { email: string; link: string }[] = [];
  readonly disabled: DisableAccountInput[] = [];
  readonly withPassword = new Set<string>();
  readonly otherAccountEmails = new Set<string>();
  private readonly invitations = new Map<string, InvitationView>();

  constructor(
    private readonly staff: InMemoryStaffAccounts,
    private readonly events: Events,
  ) {}

  asAuthService(): AuthService {
    return this as unknown as AuthService;
  }

  async createInvitedStaff(email: string): Promise<string> {
    if (this.emailTaken(email)) throw new ConflictError('Email is already in use');
    return this.staff.add({ email, fullName: null, status: 'PENDING' }).id;
  }

  async issueSetPasswordLink(accountId: string, type: EmailTokenType): Promise<string> {
    this.issuedLinks.push({ accountId, type });
    this.invitations.set(accountId, { status: 'PENDING', expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000) });
    return `https://cms/set-password?token=t${this.issuedLinks.length}`;
  }

  async changeStaffEmail(id: string, email: string): Promise<AccountStatus> {
    if (this.emailTaken(email, id)) throw new ConflictError('Email is already in use');
    const row = this.staff.rows.get(id)!;
    const status: AccountStatus = row.status === 'DISABLED' ? 'DISABLED' : 'PENDING';
    Object.assign(row, { email, status });
    this.withPassword.delete(id);
    this.expireInvitation(id);
    return status;
  }

  async disableAccount(input: DisableAccountInput): Promise<void> {
    this.disabled.push(input);
    this.staff.rows.get(input.accountId)!.status = 'DISABLED';
    this.expireInvitation(input.accountId);
  }

  async enableAccount(id: string): Promise<AccountStatus> {
    const status: AccountStatus = this.withPassword.has(id) ? 'ACTIVE' : 'PENDING';
    this.staff.rows.get(id)!.status = status;
    return status;
  }

  async invitationsOf(ids: string[]): Promise<Map<string, InvitationView>> {
    return new Map(ids.flatMap((id) => (this.invitations.has(id) ? [[id, this.invitations.get(id)!] as const] : [])));
  }

  async deliverInvitation(email: string, link: string): Promise<void> {
    this.delivered.push({ email, link });
    this.events.push('mail');
  }

  private emailTaken(email: string, exceptId?: string): boolean {
    const staffOwner = [...this.staff.rows.values()].find((r) => r.email === email && r.id !== exceptId);
    return !!staffOwner || this.otherAccountEmails.has(email);
  }

  private expireInvitation(id: string): void {
    const current = this.invitations.get(id);
    if (current?.status === 'PENDING') this.invitations.set(id, { ...current, status: 'EXPIRED' });
  }
}

function world() {
  const events: Events = [];
  const staff = new InMemoryStaffAccounts();
  const auth = new FakeAuth(staff, events);
  const audit = new InMemoryAuditLog(events);
  const runner = new PassThroughTransactionRunner(events);
  const staffAccounts = new StaffAccountService(staff, auth.asAuthService(), audit, runner);
  return { events, staff, auth, audit, runner, staffAccounts };
}

describe('StaffAccountService', () => {
  it('US-1001 AC3: lists Staff with the latest invitation of each, null when never invited', async () => {
    const w = world();
    const legacy = w.staff.add();
    const invitedId = await w.auth.createInvitedStaff('new@x.local');
    await w.auth.issueSetPasswordLink(invitedId, 'INVITATION');

    const result = await w.staffAccounts.findAllStaff(1, 10);

    expect(result.data.map((row) => [row.id, row.invitation?.status ?? null])).toEqual([
      [legacy.id, null],
      [invitedId, 'PENDING'],
    ]);
    expect(result.meta).toEqual({ page: 1, limit: 10, total: 2, totalPages: 1 });
  });

  it('US-1001: returns 404 for an id that is not a Staff account', async () => {
    const w = world();
    await expect(w.staffAccounts.findOneStaff('admin-1')).rejects.toBeInstanceOf(NotFoundError);
    await expect(w.staffAccounts.updateStaff('admin-1', { fullName: 'X' }, 'admin-1')).rejects.toBeInstanceOf(NotFoundError);
    expect(w.audit.entries).toEqual([]);
  });

  it('US-1001 AC5: renaming audits only the changed name and sends no invitation', async () => {
    const w = world();
    const s = w.staff.add({ fullName: 'Nhan Vien' });

    const view = await w.staffAccounts.updateStaff(s.id, { fullName: 'Ten Moi' }, 'admin-1');

    expect(view.fullName).toBe('Ten Moi');
    expect(w.audit.entries).toEqual([
      {
        actorUserId: 'admin-1',
        action: 'staff.update',
        entityType: 'user',
        entityId: s.id,
        before: { fullName: 'Nhan Vien' },
        after: { fullName: 'Ten Moi' },
      },
    ]);
    expect(w.auth.delivered).toEqual([]);
  });

  it('BR-AUTH-06, US-1001 AC5: changing the email locks the row, issues an invitation in the transaction and mails the new email after commit', async () => {
    const w = world();
    const s = w.staff.add({ email: 'old@x.local' });
    w.auth.withPassword.add(s.id);

    const view = await w.staffAccounts.updateStaff(s.id, { email: 'new@x.local' }, 'admin-1');

    expect(w.staff.lockedIds).toEqual([s.id]);
    expect(view).toMatchObject({ email: 'new@x.local', status: 'PENDING', invitation: { status: 'PENDING' } });
    expect(w.auth.issuedLinks).toEqual([{ accountId: s.id, type: 'INVITATION' }]);
    expect(w.audit.entries[0]).toMatchObject({
      before: { email: 'old@x.local', status: 'ACTIVE' },
      after: { email: 'new@x.local', status: 'PENDING' },
    });
    expect(w.auth.delivered).toEqual([{ email: 'new@x.local', link: 'https://cms/set-password?token=t1' }]);
    expect(w.events).toEqual(['audit', 'commit', 'mail']);
  });

  it('US-1001 AC5: changing the email of a DISABLED account keeps it DISABLED and sends no invitation', async () => {
    const w = world();
    const s = w.staff.add({ status: 'DISABLED' });

    const view = await w.staffAccounts.updateStaff(s.id, { email: 'new@x.local' }, 'admin-1');

    expect(view).toMatchObject({ email: 'new@x.local', status: 'DISABLED' });
    expect(w.auth.issuedLinks).toEqual([]);
    expect(w.auth.delivered).toEqual([]);
  });

  it('US-1001 AC5: an email owned by another account is 409 and writes no audit', async () => {
    const w = world();
    const s = w.staff.add({ email: 'old@x.local' });
    w.auth.otherAccountEmails.add('customer@x.local');

    await expect(w.staffAccounts.updateStaff(s.id, { email: 'customer@x.local' }, 'admin-1')).rejects.toBeInstanceOf(ConflictError);
    expect(w.audit.entries).toEqual([]);
    expect(w.auth.delivered).toEqual([]);
  });

  it('US-1001 AC5: writes nothing when neither the name nor the email changes', async () => {
    const w = world();
    const s = w.staff.add({ email: 'same@x.local', fullName: 'Nhan Vien' });

    await w.staffAccounts.updateStaff(s.id, { fullName: 'Nhan Vien', email: 'same@x.local' }, 'admin-1');

    expect(w.audit.entries).toEqual([]);
    expect(w.auth.issuedLinks).toEqual([]);
  });

  it('US-1001 AC5: does not mail the invitation when the audit write fails (the transaction rolls back)', async () => {
    const w = world();
    const s = w.staff.add();
    w.audit.failNext = true;

    await expect(w.staffAccounts.updateStaff(s.id, { email: 'new@x.local' }, 'admin-1')).rejects.toThrow('audit down');
    expect(w.events).not.toContain('commit');
    expect(w.auth.delivered).toEqual([]);
  });
});
