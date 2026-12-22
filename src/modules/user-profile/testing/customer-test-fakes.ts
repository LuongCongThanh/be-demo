import type { Paginated } from '#src/common/pagination/paginate.js';
import {
  AuthService,
  type AccountDisablementView,
  type AccountStatus,
  type DisableAccountInput,
  type SignInMethods,
} from '#src/modules/auth/services/auth.service.js';
import { CustomerAccountRepository } from '#src/modules/user-profile/services/contracts/customer-account.repository.js';
import { PersonalDataAccessLog } from '#src/modules/user-profile/services/contracts/personal-data-access-log.port.js';
import { CustomerAccountService } from '#src/modules/user-profile/services/customer-account.service.js';
import { InMemoryAuditLog, PassThroughTransactionRunner } from '#src/modules/user-profile/testing/staff-test-fakes.js';
import type { CustomerAccount, CustomerListFilter } from '#src/modules/user-profile/models/customer-account.model.js';

/** Fake in-memory cho unit test của service Khách hàng back-office (fake implement đúng Port, không `vi.fn()`). */

/** Dòng `users` là Khách hàng; id khác không có ở đây, giống bộ lọc `role: CUSTOMER` của adapter thật. */
export class InMemoryCustomerAccounts extends CustomerAccountRepository {
  readonly rows = new Map<string, CustomerAccount>();
  readonly filters: CustomerListFilter[] = [];
  readonly lockedIds: string[] = [];
  private nextId = 1;

  add(over: Partial<CustomerAccount> = {}): CustomerAccount {
    const row: CustomerAccount = {
      id: `c${this.nextId}`,
      email: `customer${this.nextId++}@x.local`,
      fullName: 'Khach Hang',
      phone: '0912345678',
      status: 'ACTIVE',
      createdAt: new Date(0),
      ...over,
    };
    this.rows.set(row.id, row);
    return row;
  }

  async findCustomerPage(filter: CustomerListFilter, page: number, limit: number): Promise<Paginated<CustomerAccount>> {
    this.filters.push(filter);
    const all = [...this.rows.values()];
    const data = all.slice((page - 1) * limit, page * limit).map((r) => ({ ...r }));
    return { data, meta: { page, limit, total: all.length, totalPages: Math.ceil(all.length / limit) } };
  }

  async findCustomer(id: string, options?: { lockForUpdate?: boolean }): Promise<CustomerAccount | null> {
    if (options?.lockForUpdate) this.lockedIds.push(id);
    const row = this.rows.get(id);
    return row ? { ...row } : null;
  }
}

/** Thay `AuthService`: trả cách đăng nhập và Lần khoá đã đặt sẵn; kế thừa để TypeScript kiểm chữ ký theo `AuthService` thật. */
export class FakeCustomerAuth extends AuthService {
  readonly methods = new Map<string, SignInMethods>();
  readonly disablements = new Map<string, AccountDisablementView>();
  readonly disabled: DisableAccountInput[] = [];

  constructor(private readonly customers: InMemoryCustomerAccounts) {
    super(undefined as never, undefined as never);
  }

  /** Giống `AccountLifecycleService`: đổi trạng thái dòng và ghi Lần khoá. */
  override async disableAccount(input: DisableAccountInput): Promise<void> {
    this.disabled.push(input);
    this.customers.rows.get(input.accountId)!.status = 'DISABLED';
  }

  override async enableAccount(id: string): Promise<AccountStatus> {
    const { hasPassword, googleLinked } = await this.signInMethodsOf(id);
    const status: AccountStatus = hasPassword || googleLinked ? 'ACTIVE' : 'PENDING';
    this.customers.rows.get(id)!.status = status;
    return status;
  }

  override async signInMethodsOf(id: string): Promise<SignInMethods> {
    return this.methods.get(id) ?? { hasPassword: true, googleLinked: false };
  }

  override async lastDisablementOf(id: string): Promise<AccountDisablementView | null> {
    return this.disablements.get(id) ?? null;
  }
}

export class RecordingPersonalDataAccessLog extends PersonalDataAccessLog {
  readonly phoneSearches: { actorUserId: string; phone: string }[] = [];
  readonly detailViews: { actorUserId: string; customerId: string }[] = [];
  /** Gán để giả lập lệnh ghi lịch sử lỗi (Ticket 116 AC06). */
  failWith: Error | null = null;

  async phoneSearched(entry: { actorUserId: string; phone: string }): Promise<void> {
    if (this.failWith) throw this.failWith;
    this.phoneSearches.push(entry);
  }

  async detailViewed(entry: { actorUserId: string; customerId: string }): Promise<void> {
    if (this.failWith) throw this.failWith;
    this.detailViews.push(entry);
  }
}

/** Bộ fake đã nối với nhau, cộng một `CustomerAccountService` thật dùng chung các fake đó. */
export function customerTestWorld() {
  const events: string[] = [];
  const customers = new InMemoryCustomerAccounts();
  const auth = new FakeCustomerAuth(customers);
  const accessLog = new RecordingPersonalDataAccessLog();
  const audit = new InMemoryAuditLog(events);
  const runner = new PassThroughTransactionRunner(events);
  const service = new CustomerAccountService(customers, auth, accessLog, audit, runner);
  return { events, customers, auth, accessLog, audit, runner, service };
}
