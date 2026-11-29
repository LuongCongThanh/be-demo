import type { Paginated } from '#src/common/pagination/paginate.js';
import type { StaffAccount } from '#src/modules/identity/internal-account/domain/staff-account.model.js';
import type { PaginatedStaffResponseDto } from '#src/modules/identity/internal-account/admin/dto/paginated-staff-response.dto.js';
import type { StaffResponseDto } from '#src/modules/identity/internal-account/admin/dto/staff-response.dto.js';

export function toStaffResponse(user: StaffAccount): StaffResponseDto {
  return {
    id: user.id,
    email: user.email,
    name: user.fullName,
    status: user.status,
    roles: user.roles,
    createdAt: user.createdAt,
    updatedAt: user.updatedAt,
  };
}

export function toPaginatedStaffResponse(page: Paginated<StaffAccount>): PaginatedStaffResponseDto {
  return { ...page, data: page.data.map(toStaffResponse) };
}
