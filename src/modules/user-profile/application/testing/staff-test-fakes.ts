import { ConflictError } from '#src/common/errors/business-errors.js';
import type { Paginated } from '#src/common/pagination/paginate.js';
import { AuditLog, type AuditEntry } from '#src/infrastructure/audit/audit-log.port.js';
import { TransactionRunner } from '#src/infrastructure/database/transaction-runner.port.js';
import {
  AuthService,
  type AccountStatus,
  type DisableAccountInput,
  type EmailTokenType,
  type InvitationView,
} from '#src/modules/auth/services/auth.service.js';
import { StaffAccountRepository } from '#src/modules/user-profile/application/ports/staff-account.repository.js';
import { StaffAccountService } from '#src/modules/user-profile/application/staff-account.service.js';
import type { StaffAccount } from '#src/modules/user-profile/domain/staff-account.model.js';

/**
 * Fake in-memory cho unit test của các service Quản lý shop (testing/strategy.md: fake implement đúng Port, không
 * `vi.fn()`). Một nhật ký sự kiện chung cho cả bộ fake, để test kiểm thứ tự audit, commit và gửi thư.
 */
export type StaffTestEvents = string[];

/** Dòng `users` là Staff; id khác không có ở đây, giống bộ lọc `role: STAFF` của adapter thật. */
export class InMemoryStaffAccounts extends StaffAccountRepository {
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

  row(id: string): StaffAccount {
    const row = this.rows.get(id);
    if (!row) throw new Error(`no staff row ${id}`);
    return row;
  }

  async findStaffPage(page: number, limit: number): Promise<Paginated<StaffAccount>> {
    const all = [...this.rows.values()];
    const data = all.slice((page - 1) * limit, page * limit).map((r) => ({ ...r }));
    return { data, meta: { page, limit, total: all.length, totalPages: Math.ceil(all.length / limit) } };
  }

  async findStaff(id: string, options?: { lockForUpdate?: boolean }): Promise<StaffAccount | null> {
    if (options?.lockForUpdate) this.lockedIds.push(id);
    const row = this.rows.get(id);
    return row ? { ...row } : null;
  }

  async updateName(id: string, fullName: string): Promise<StaffAccount> {
    const row = this.row(id);
    row.fullName = fullName;
    return { ...row };
  }
}

export class InMemoryAuditLog extends AuditLog {
  readonly entries: AuditEntry[] = [];
  failNext = false;

  constructor(private readonly events: StaffTestEvents) {
    super();
  }

  async record(entry: AuditEntry): Promise<void> {
    if (this.failNext) throw new Error('audit down');
    this.entries.push(entry);
    this.events.push('audit');
  }
}

/** Chạy thẳng `work`, chỉ ghi `commit` khi `work` trả về; lỗi ném ra là chỗ runner thật rollback. */
export class PassThroughTransactionRunner extends TransactionRunner {
  constructor(private readonly events: StaffTestEvents) {
    super();
  }

  async run<T>(work: () => Promise<T>): Promise<T> {
    const result = await work();
    this.events.push('commit');
    return result;
  }
}

/**
 * Thay `AuthService` (class công khai của `auth`, không phải Port của module này): áp phần Tài khoản của mỗi lời gọi
 * lên cùng các dòng in-memory và ghi lại yêu cầu. Kế thừa để TypeScript kiểm chữ ký theo `AuthService` thật; không
 * dùng các dependency của lớp cha.
 */
export class FakeAuth extends AuthService {
  readonly issuedLinks: { accountId: string; type: EmailTokenType }[] = [];
  readonly delivered: { email: string; link: string }[] = [];
  readonly disabled: DisableAccountInput[] = [];
  readonly withPassword = new Set<string>();
  readonly otherAccountEmails = new Set<string>();
  private readonly invitations = new Map<string, InvitationView>();

  constructor(
    private readonly staff: InMemoryStaffAccounts,
    private readonly events: StaffTestEvents,
  ) {
    super(undefined as never, undefined as never);
  }

  override async createInvitedStaff(email: string): Promise<string> {
    if (this.emailTaken(email)) throw new ConflictError('Email is already in use');
    return this.staff.add({ email, fullName: null, status: 'PENDING' }).id;
  }

  override async issueSetPasswordLink(accountId: string, type: EmailTokenType): Promise<string> {
    this.issuedLinks.push({ accountId, type });
    this.invitations.set(accountId, { status: 'PENDING', expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000) });
    return `https://cms/set-password?token=t${this.issuedLinks.length}`;
  }

  override async changeStaffEmail(id: string, email: string): Promise<AccountStatus> {
    if (this.emailTaken(email, id)) throw new ConflictError('Email is already in use');
    const row = this.staff.row(id);
    const status: AccountStatus = row.status === 'DISABLED' ? 'DISABLED' : 'PENDING';
    Object.assign(row, { email, status });
    this.withPassword.delete(id);
    this.expireInvitation(id);
    return status;
  }

  override async disableAccount(input: DisableAccountInput): Promise<void> {
    this.disabled.push(input);
    this.staff.row(input.accountId).status = 'DISABLED';
    this.expireInvitation(input.accountId);
  }

  override async enableAccount(id: string): Promise<AccountStatus> {
    const status: AccountStatus = this.withPassword.has(id) ? 'ACTIVE' : 'PENDING';
    this.staff.row(id).status = status;
    return status;
  }

  override async invitationsOf(ids: string[]): Promise<Map<string, InvitationView>> {
    const found = ids.flatMap((id) => {
      const view = this.invitations.get(id);
      return view ? [[id, view] as const] : [];
    });
    return new Map(found);
  }

  override async deliverInvitation(email: string, link: string): Promise<void> {
    this.delivered.push({ email, link });
    this.events.push('mail');
  }

  private emailTaken(email: string, exceptId?: string): boolean {
    const staffOwner = [...this.staff.rows.values()].some((r) => r.email === email && r.id !== exceptId);
    return staffOwner || this.otherAccountEmails.has(email);
  }

  private expireInvitation(id: string): void {
    const current = this.invitations.get(id);
    if (current?.status === 'PENDING') this.invitations.set(id, { ...current, status: 'EXPIRED' });
  }
}

/** Bộ fake đã nối với nhau, cộng một `StaffAccountService` thật dùng chung các fake đó. */
export function staffTestWorld() {
  const events: StaffTestEvents = [];
  const staff = new InMemoryStaffAccounts();
  const auth = new FakeAuth(staff, events);
  const audit = new InMemoryAuditLog(events);
  const runner = new PassThroughTransactionRunner(events);
  const staffAccounts = new StaffAccountService(staff, auth, audit, runner);
  return { events, staff, auth, audit, runner, staffAccounts };
}
