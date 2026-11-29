import { ADMIN_ROLE_PERMISSIONS, Permission } from '#src/security/contracts/permission.enum.js';
import type { PermissionGroup, Role } from '#src/modules/identity/access/domain/role.model.js';

export const ADMIN_ROLE_NAME = 'Admin';

export const ROLE_NOT_FOUND = 'Role not found';
export const ACCOUNT_NOT_FOUND = 'Internal account not found';
export const ROLE_NAME_IN_USE = 'Role name is already in use';
export const ADMIN_ROLE_READ_ONLY = 'The Admin role is read-only: it always holds every permission';
export const SYSTEM_ROLE_NOT_RENAMEABLE = 'System roles cannot be renamed';
export const SYSTEM_ROLE_NOT_DELETABLE = 'System roles cannot be deleted';
export const ADMIN_ROLE_ALREADY_ASSIGNED = 'The Admin role is already assigned to another account';
export const SOLE_ADMIN_KEEPS_ROLE = 'The sole active Admin account cannot lose the Admin role';
export const SOLE_ADMIN_NOT_DISABLED = 'The sole active Admin account cannot be disabled';

const KNOWN_PERMISSIONS: ReadonlySet<string> = new Set(Object.values(Permission));

export function isAdminRole(role: { name: string; isSystem: boolean }): boolean {
  return role.isSystem && role.name === ADMIN_ROLE_NAME;
}

export function sortedUnique<T extends string>(permissions: readonly T[]): T[] {
  return [...new Set(permissions)].sort();
}

/** Quyền thực của Vai trò: `Admin` = toàn bộ enum trong code; còn lại đọc DB, bỏ chuỗi lạ. */
export function grantedPermissions(role: Pick<Role, 'name' | 'isSystem' | 'permissions'>): Permission[] {
  if (isAdminRole(role)) return sortedUnique(ADMIN_ROLE_PERMISSIONS);
  return sortedUnique(role.permissions.filter((p): p is Permission => KNOWN_PERMISSIONS.has(p)));
}

/** Danh sách Quyền (enum) nhóm theo tiền tố, theo thứ tự khai báo trong enum. */
export function permissionGroups(): PermissionGroup[] {
  const groups = new Map<string, Permission[]>();
  for (const permission of Object.values(Permission)) {
    const group = permission.split('_')[0];
    groups.set(group, [...(groups.get(group) ?? []), permission]);
  }
  return [...groups].map(([group, permissions]) => ({ group, permissions }));
}
