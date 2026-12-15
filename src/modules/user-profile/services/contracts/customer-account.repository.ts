import type { Paginated } from '#src/common/pagination/paginate.js';
import type { CustomerAccount, CustomerListFilter } from '#src/modules/user-profile/models/customer-account.model.js';

/**
 * Đọc Tài khoản Khách hàng cho back-office (chỉ đọc cột hồ sơ). Trạng thái, mật khẩu, Phiên đăng nhập và Lần khoá
 * là của `auth`: đổi hay đọc qua `AuthService`, không qua port này.
 */
export abstract class CustomerAccountRepository {
  /** Mới nhất trước; chỉ Khách hàng. Email khớp một phần không phân biệt hoa thường, số điện thoại khớp một phần. */
  abstract findCustomerPage(filter: CustomerListFilter, page: number, limit: number): Promise<Paginated<CustomerAccount>>;
  /** Chỉ Khách hàng: Quản lý shop/Admin trả `null`. `lockForUpdate` khoá dòng `users` đến hết giao dịch hiện tại. */
  abstract findCustomer(id: string, options?: { lockForUpdate?: boolean }): Promise<CustomerAccount | null>;
}
