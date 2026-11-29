import type {
  Account,
  AddressFields,
  CustomerAddress,
  LoginState,
  NewAccount,
  ProfileChanges,
  SessionState,
} from '#src/modules/identity/auth/domain/account.model.js';

/** Mọi đọc/ghi `users` (phía đăng nhập) và `customer_addresses`. */
export abstract class AccountRepository {
  abstract findByEmail(email: string): Promise<Account | null>;
  abstract findByGoogleSubjectOrEmail(googleSubject: string, email: string): Promise<Account | null>;
  /** Ném lỗi "không tìm thấy" của Prisma (bộ lọc đổi thành 404) khi Tài khoản không tồn tại. */
  abstract getById(id: string): Promise<Account>;
  abstract findSessionState(id: string): Promise<SessionState | null>;
  /** Ném `ConflictError(EMAIL_IN_USE_MESSAGE)` khi đụng unique `email`. Tài khoản luôn là CUSTOMER, ACTIVE. */
  abstract createCustomer(account: NewAccount): Promise<Account>;
  abstract updateLoginState(id: string, state: LoginState): Promise<void>;
  /** Đặt lại bộ đếm đăng nhập sai và mở khoá. */
  abstract clearLoginLock(id: string): Promise<void>;
  abstract linkGoogleSubject(id: string, googleSubject: string): Promise<Account>;
  abstract markEmailVerified(id: string): Promise<void>;
  abstract setPasswordHash(id: string, passwordHash: string): Promise<void>;
  /** Chỉ Tài khoản CUSTOMER; ngược lại ném lỗi "không tìm thấy" của Prisma. */
  abstract updateCustomerProfile(id: string, changes: ProfileChanges): Promise<Account>;

  /** Địa chỉ mặc định trước, rồi mới nhất trước. */
  abstract listAddresses(userId: string): Promise<CustomerAddress[]>;
  abstract findAddress(userId: string, addressId: string): Promise<CustomerAddress | null>;
  abstract clearDefaultAddress(userId: string): Promise<void>;
  abstract createAddress(userId: string, fields: AddressFields): Promise<CustomerAddress>;
  abstract updateAddress(addressId: string, fields: AddressFields): Promise<CustomerAddress>;
  /** Trả số dòng đã xoá. */
  abstract deleteAddress(userId: string, addressId: string): Promise<number>;
}
