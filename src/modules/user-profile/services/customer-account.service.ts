import { Injectable } from '@nestjs/common';
import { AuditLog } from '#src/infrastructure/audit/audit-log.port.js';
import { TransactionRunner } from '#src/infrastructure/database/transaction-runner.port.js';
import { NotFoundError } from '#src/common/errors/business-errors.js';
import type { Paginated } from '#src/common/pagination/paginate.js';
import { AuthService } from '#src/modules/auth/services/auth.service.js';
import { CustomerAccountRepository } from '#src/modules/user-profile/services/contracts/customer-account.repository.js';
import { PersonalDataAccessLog } from '#src/modules/user-profile/services/contracts/personal-data-access-log.port.js';
import { CUSTOMER_NOT_FOUND, assertCanDisable, assertCanEnable, classifySearch } from '#src/modules/user-profile/models/customer-account-rules.js';
import type { CustomerAccount, CustomerAccountDetail } from '#src/modules/user-profile/models/customer-account.model.js';
import type { AccountStatus } from '#src/modules/user-profile/models/staff-account.model.js';

export interface CustomerListQuery {
  q?: string;
  status?: AccountStatus;
}

/**
 * Quản lý shop và Admin xem Tài khoản Khách hàng (US-1301). Mọi truy vấn lọc `role: CUSTOMER`, nên `:id` của
 * Quản lý shop/Admin → 404. Cách đăng nhập và Lần khoá gần nhất là của `auth`, đọc qua `AuthService`.
 */
@Injectable()
export class CustomerAccountService {
  constructor(
    private readonly accounts: CustomerAccountRepository,
    private readonly auth: AuthService,
    private readonly accessLog: PersonalDataAccessLog,
    private readonly auditLog: AuditLog,
    private readonly transactionRunner: TransactionRunner,
  ) {}

  /** Tìm theo số điện thoại thì ghi lịch sử truy cập (Q1, Q3); tìm theo email thì không. */
  async findAllCustomers(query: CustomerListQuery, page: number, limit: number, actorUserId: string): Promise<Paginated<CustomerAccount>> {
    const term = classifySearch(query.q);
    const result = await this.accounts.findCustomerPage({ term, status: query.status }, page, limit);
    if (term?.kind === 'phone') await this.accessLog.phoneSearched({ actorUserId, phone: term.value });
    return result;
  }

  async findOneCustomer(id: string, actorUserId: string): Promise<CustomerAccountDetail> {
    const detail = await this.buildDetail(id);
    await this.accessLog.detailViewed({ actorUserId, customerId: id });
    return detail;
  }

  /** Chi tiết không ghi lịch sử truy cập: khoá/mở khoá trả chi tiết mà không phải là một lần xem. */
  private async buildDetail(id: string): Promise<CustomerAccountDetail> {
    const customer = await this.accounts.findCustomer(id);
    if (!customer) throw new NotFoundError(CUSTOMER_NOT_FOUND);
    const [methods, lastDisablement] = await Promise.all([this.auth.signInMethodsOf(id), this.auth.lastDisablementOf(id)]);
    return { ...customer, ...methods, lastDisablement };
  }

  /** Mọi phiên mất hiệu lực ngay, ghi Lần khoá (BR-AUTH-06) và audit cùng giao dịch; không gửi thư. Chỉ từ PENDING/ACTIVE. */
  async disableCustomer(id: string, reason: string, actorUserId: string): Promise<CustomerAccountDetail> {
    await this.transactionRunner.run(async () => {
      const current = await this.lockCustomer(id);
      assertCanDisable(current.status);
      await this.auth.disableAccount({ accountId: id, actorId: actorUserId, reason });
      await this.auditLog.record({
        actorUserId,
        action: 'customer.disable',
        entityType: 'user',
        entityId: id,
        before: { status: current.status },
        after: { status: 'DISABLED' },
        reason,
      });
    });
    return this.buildDetail(id);
  }

  /** Có mật khẩu hoặc Google thì Hoạt động, không thì Chờ kích hoạt. Chỉ từ DISABLED. */
  async enableCustomer(id: string, actorUserId: string): Promise<CustomerAccountDetail> {
    await this.transactionRunner.run(async () => {
      const current = await this.lockCustomer(id);
      assertCanEnable(current.status);
      const status = await this.auth.enableAccount(id);
      await this.auditLog.record({
        actorUserId,
        action: 'customer.enable',
        entityType: 'user',
        entityId: id,
        before: { status: current.status },
        after: { status },
      });
    });
    return this.buildDetail(id);
  }

  private async lockCustomer(id: string): Promise<CustomerAccount> {
    const customer = await this.accounts.findCustomer(id, { lockForUpdate: true });
    if (!customer) throw new NotFoundError(CUSTOMER_NOT_FOUND);
    return customer;
  }
}
