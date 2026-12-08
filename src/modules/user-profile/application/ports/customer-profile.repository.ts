import type {
  AddressFields,
  CustomerAddress,
  CustomerProfileRecord,
  ProfileChanges,
} from '#src/modules/user-profile/domain/customer-profile.model.js';

/** Đọc/ghi Hồ sơ Khách hàng (cột hồ sơ của `users`) và sổ địa chỉ `customer_addresses`. */
export abstract class CustomerProfileRepository {
  /** Ném lỗi "không tìm thấy" của Prisma (bộ lọc đổi thành 404) khi Tài khoản không tồn tại. */
  abstract getById(id: string): Promise<CustomerProfileRecord>;
  /** Chỉ Tài khoản CUSTOMER; ngược lại ném lỗi "không tìm thấy" của Prisma. */
  abstract updateCustomerProfile(id: string, changes: ProfileChanges): Promise<CustomerProfileRecord>;

  /** Địa chỉ mặc định trước, rồi mới nhất trước. */
  abstract listAddresses(userId: string): Promise<CustomerAddress[]>;
  abstract findAddress(userId: string, addressId: string): Promise<CustomerAddress | null>;
  abstract clearDefaultAddress(userId: string): Promise<void>;
  abstract createAddress(userId: string, fields: AddressFields): Promise<CustomerAddress>;
  abstract updateAddress(addressId: string, fields: AddressFields): Promise<CustomerAddress>;
  /** Trả số dòng đã xoá. */
  abstract deleteAddress(userId: string, addressId: string): Promise<number>;
}
