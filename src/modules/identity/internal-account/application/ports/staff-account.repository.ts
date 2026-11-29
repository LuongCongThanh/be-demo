import type { Paginated } from '#src/common/pagination/paginate.js';
import type {
  AccountStatus,
  InternalAccount,
  NewInternalAccount,
  StaffAccount,
} from '#src/modules/identity/internal-account/domain/staff-account.model.js';

/** Mọi đọc/ghi `users` (loại STAFF/ADMIN), `user_roles` lúc tạo và thu hồi `refresh_tokens` khi vô hiệu hoá. */
export abstract class StaffAccountRepository {
  abstract emailExists(email: string): Promise<boolean>;
  /** Khoá dòng Vai trò hệ thống `Admin` tới hết giao dịch (chặn hai Admin được tạo đồng thời). */
  abstract lockAdminRole(): Promise<void>;
  abstract hasActiveAdmin(): Promise<boolean>;
  /** Tạo tài khoản ACTIVE, đã xác thực email, gán Vai trò hệ thống cùng tên loại. Ném `ConflictError` khi trùng email (race). */
  abstract create(account: NewInternalAccount): Promise<InternalAccount>;
  /** Mới nhất trước; chỉ Staff. */
  abstract findStaffPage(page: number, limit: number): Promise<Paginated<StaffAccount>>;
  /** Chỉ Staff: Admin/Khách hàng trả `null`. Với `lockForUpdate`, khoá dòng `users` trước khi đọc. */
  abstract findStaff(id: string, options?: { lockForUpdate?: boolean }): Promise<StaffAccount | null>;
  abstract updateName(id: string, fullName: string): Promise<StaffAccount>;
  /** Khi vô hiệu hoá: tăng `session_version` và thu hồi mọi refresh token còn hiệu lực. */
  abstract updateStatus(id: string, status: AccountStatus): Promise<StaffAccount>;
}
