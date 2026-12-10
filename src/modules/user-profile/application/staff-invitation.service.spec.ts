import { describe, expect, it } from 'vitest';
import { ConflictError, NotFoundError } from '#src/common/errors/business-errors.js';
import type { Paginated } from '#src/common/pagination/paginate.js';
import { AuditLog, type AuditEntry } from '#src/infrastructure/audit/audit-log.port.js';
import { TransactionRunner } from '#src/infrastructure/database/transaction-runner.port.js';
import type { AccountStatus, AuthService, DisableAccountInput, EmailTokenType, InvitationView } from '#src/modules/auth/services/auth.service.js';
import { StaffAccountRepository } from '#src/modules/user-profile/application/ports/staff-account.repository.js';
import { StaffAccountService } from '#src/modules/user-profile/application/staff-account.service.js';
import type { StaffAccount } from '#src/modules/user-profile/domain/staff-account.model.js';
import { StaffInvitationService } from '#src/modules/user-profile/application/staff-invitation.service.js';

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

function setup() {
  const w = world();
  return { ...w, service: new StaffInvitationService(w.staffAccounts, w.auth.asAuthService(), w.audit, w.runner) };
}

describe('StaffInvitationService', () => {
  it('US-1001 AC1: invites by email: creates a pending account, issues an INVITATION link, audits, commits, then mails', async () => {
    const h = setup();

    const view = await h.service.invite('s@x.local', 'admin-1');

    expect(view).toMatchObject({ email: 's@x.local', fullName: null, status: 'PENDING', invitation: { status: 'PENDING' } });
    expect(h.auth.issuedLinks).toEqual([{ accountId: view.id, type: 'INVITATION' }]);
    expect(h.audit.entries).toEqual([
      {
        actorUserId: 'admin-1',
        action: 'staff.invite',
        entityType: 'user',
        entityId: view.id,
        after: { email: 's@x.local', role: 'STAFF', status: 'PENDING' },
      },
    ]);
    expect(h.auth.delivered).toEqual([{ email: 's@x.local', link: 'https://cms/set-password?token=t1' }]);
    expect(h.events).toEqual(['audit', 'commit', 'mail']);
  });

  it('BR-AUTH-01, US-1001 AC1: an email already used by any account is 409 and sends nothing', async () => {
    const h = setup();
    h.auth.otherAccountEmails.add('customer@x.local');

    await expect(h.service.invite('customer@x.local', 'admin-1')).rejects.toBeInstanceOf(ConflictError);
    expect(h.audit.entries).toEqual([]);
    expect(h.auth.delivered).toEqual([]);
  });

  it('US-1001 AC1: sends no email when the invitation transaction fails', async () => {
    const h = setup();
    h.audit.failNext = true;

    await expect(h.service.invite('s@x.local', 'admin-1')).rejects.toThrow('audit down');
    expect(h.events).not.toContain('commit');
    expect(h.auth.delivered).toEqual([]);
  });

  it('BR-AUTH-02, US-1001 AC4: resends to a pending account under the row lock, audits, then mails a new link', async () => {
    const h = setup();
    const invited = await h.service.invite('s@x.local', 'admin-1');

    await h.service.resend(invited.id, 'admin-2');

    expect(h.staff.lockedIds).toEqual([invited.id]);
    expect(h.audit.entries[1]).toEqual({
      actorUserId: 'admin-2',
      action: 'staff.invitation.resend',
      entityType: 'user',
      entityId: invited.id,
      after: { email: 's@x.local' },
    });
    expect(h.auth.delivered.map((m) => m.link)).toEqual(['https://cms/set-password?token=t1', 'https://cms/set-password?token=t2']);
  });

  it.each(['ACTIVE', 'DISABLED'] as const)('US-1001 AC4: refuses to resend to a %s account with 409', async (status) => {
    const h = setup();
    const s = h.staff.add({ status });

    await expect(h.service.resend(s.id, 'admin-1')).rejects.toBeInstanceOf(ConflictError);
    expect(h.auth.issuedLinks).toEqual([]);
    expect(h.audit.entries).toEqual([]);
  });

  it('US-1001 AC4: resending to an id that is not a Staff account is 404', async () => {
    const h = setup();
    await expect(h.service.resend('customer-1', 'admin-1')).rejects.toBeInstanceOf(NotFoundError);
  });
});
