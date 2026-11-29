import type { Paginated } from '#src/common/pagination/paginate.js';
import { grantedPermissions } from '#src/modules/identity/access/domain/role-rules.js';
import type { Role } from '#src/modules/identity/access/domain/role.model.js';
import type {
  PaginatedRoleResponseDto,
  RoleResponseDto,
} from '#src/modules/identity/access/admin/dto/role-response.dto.js';

export function toRoleResponse(role: Role): RoleResponseDto {
  return {
    id: role.id,
    name: role.name,
    description: role.description,
    isSystem: role.isSystem,
    permissions: grantedPermissions(role),
    accountCount: role.accountCount,
    createdAt: role.createdAt,
    updatedAt: role.updatedAt,
  };
}

export function toPaginatedRoleResponse(page: Paginated<Role>): PaginatedRoleResponseDto {
  return { ...page, data: page.data.map(toRoleResponse) };
}
