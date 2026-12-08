import type { Paginated } from '#src/common/pagination/paginate.js';
import type { StaffAccount } from '#src/modules/user-profile/domain/staff-account.model.js';

/**
 * Đọc Tài khoản Quản lý shop (kèm Vai trò, chỉ đọc) và ghi cột hồ sơ của họ. Trạng thái, mật khẩu,
 * `session_version` và Vai trò là của `auth`: đổi qua `AuthService`, không qua port này.
 */
export abstract class StaffAccountRepository {
  /** Mới nhất trước; chỉ Staff. */
  abstract findStaffPage(page: number, limit: number): Promise<Paginated<StaffAccount>>;
  /** Chỉ Staff: Admin/Khách hàng trả `null`. Với `lockForUpdate`, khoá dòng `users` trước khi đọc. */
  abstract findStaff(id: string, options?: { lockForUpdate?: boolean }): Promise<StaffAccount | null>;
  abstract updateName(id: string, fullName: string): Promise<StaffAccount>;
}
