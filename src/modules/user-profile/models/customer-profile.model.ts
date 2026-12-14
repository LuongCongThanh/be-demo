/** Cột hồ sơ của Tài khoản mà `user-profile` đọc/ghi (bảng `users`); số điện thoại và ngôn ngữ chỉ Khách hàng sửa. */
export interface CustomerProfileRecord {
  id: string;
  email: string;
  /** Khách hàng luôn được tạo kèm họ tên; cột cho phép null vì Quản lý shop được mời (Ticket 97). */
  fullName: string | null;
  /** `null` khi Tài khoản chưa nhập số điện thoại (Chờ kích hoạt, ADR 0022). */
  phone: string | null;
  interfaceLocale: string;
  emailLocale: string;
}

export interface ProfileChanges {
  fullName?: string;
  phone?: string;
  interfaceLocale?: 'vi' | 'en';
  emailLocale?: 'vi' | 'en';
}

export interface AddressFields {
  fullName: string;
  phone: string;
  provinceCode: string;
  provinceName: string;
  wardCode: string;
  wardName: string;
  addressLine: string;
  isDefault?: boolean;
}

export interface CustomerAddress extends AddressFields {
  id: string;
  userId: string;
  isDefault: boolean;
  createdAt: Date;
  updatedAt: Date;
}
