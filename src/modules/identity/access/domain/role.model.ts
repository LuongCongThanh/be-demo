import type { Permission } from '#src/security/contracts/permission.enum.js';

/** Vai trò kèm Quyền đang lưu trong DB (chuỗi thô) và số Tài khoản đang giữ. */
export interface Role {
  id: string;
  name: string;
  description: string | null;
  isSystem: boolean;
  /** Quyền lưu trong `role_permissions`; Quyền thực của Vai trò tính bằng `grantedPermissions`. */
  permissions: string[];
  accountCount: number;
  createdAt: Date;
  updatedAt: Date;
}

export interface NewRole {
  name: string;
  description?: string;
  permissions: Permission[];
}

export interface RoleChanges {
  name?: string;
  description?: string;
}

export interface RoleSummary {
  id: string;
  name: string;
  isSystem: boolean;
}

export interface AccountRoles {
  accountId: string;
  roles: RoleSummary[];
}

export interface InternalAccountRef {
  id: string;
  status: string;
}

export interface PermissionGroup {
  group: string;
  permissions: Permission[];
}
