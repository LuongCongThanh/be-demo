import type { Paginated } from '#src/common/pagination/paginate.js';
import type {
  GrantedRole,
  InternalAccountRef,
  NewRole,
  Role,
  RoleChanges,
  RoleSummary,
} from '#src/modules/identity/access/domain/role.model.js';

/** Mọi đọc/ghi `roles`, `role_permissions`, `user_roles` và việc kết thúc phiên của Tài khoản bị đổi Quyền. */
export abstract class RoleRepository {
  /** Theo tên tăng dần. */
  abstract findPage(page: number, limit: number): Promise<Paginated<Role>>;
  /** Với `lockForUpdate`, khoá dòng `roles` tới hết giao dịch trước khi đọc. */
  abstract findById(id: string, options?: { lockForUpdate?: boolean }): Promise<Role | null>;
  /** Tên trùng không phân biệt hoa thường, bỏ qua Vai trò `exceptId`. */
  abstract nameTaken(name: string, exceptId?: string): Promise<boolean>;
  /** Ném `ConflictError(ROLE_NAME_IN_USE)` khi đụng unique `name` (race). */
  abstract create(role: NewRole): Promise<Role>;
  abstract update(id: string, changes: RoleChanges): Promise<void>;
  abstract replacePermissions(id: string, permissions: string[]): Promise<void>;
  abstract delete(id: string): Promise<void>;
  abstract findHolderIds(roleId: string): Promise<string[]>;
  /** Có Tài khoản khác `exceptUserId` giữ Vai trò (chỉ tính Tài khoản ACTIVE khi `activeOnly`). */
  abstract hasOtherHolder(roleId: string, exceptUserId: string, options?: { activeOnly?: boolean }): Promise<boolean>;
  /** Tài khoản đang giữ Vai trò hệ thống `Admin`. */
  abstract holdsAdminRole(userId: string): Promise<boolean>;
  /** Tài khoản nội bộ = loại STAFF hoặc ADMIN. Với `lockForUpdate`, khoá dòng `users` trước khi đọc. */
  abstract findInternalAccount(id: string, options?: { lockForUpdate?: boolean }): Promise<InternalAccountRef | null>;
  /** Vai trò Tài khoản đang giữ, kèm Quyền thô. */
  abstract findGrantedRoles(userId: string): Promise<GrantedRole[]>;
  /** Sắp theo tên. */
  abstract findHeldRoles(userId: string): Promise<RoleSummary[]>;
  abstract assign(userId: string, roleId: string): Promise<void>;
  abstract unassign(userId: string, roleId: string): Promise<void>;
  /** Tăng `session_version` của các Tài khoản (access token cũ mất hiệu lực). Refresh token do auth thu hồi. */
  abstract endSessions(userIds: string[]): Promise<void>;
}
