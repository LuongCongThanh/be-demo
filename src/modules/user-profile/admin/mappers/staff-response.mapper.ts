import type { Paginated } from '#src/common/pagination/paginate.js';
import type { StaffAccountView } from '#src/modules/user-profile/domain/staff-account.model.js';
import type { PaginatedStaffResponseDto } from '#src/modules/user-profile/admin/dto/paginated-staff-response.dto.js';
import type { StaffResponseDto } from '#src/modules/user-profile/admin/dto/staff-response.dto.js';

export function toStaffResponse(user: StaffAccountView): StaffResponseDto {
  return {
    id: user.id,
    email: user.email,
    fullName: user.fullName,
    status: user.status,
    role: 'STAFF',
    invitationStatus: user.invitation?.status ?? null,
    invitationExpiresAt: user.invitation?.expiresAt ?? null,
    createdAt: user.createdAt,
    updatedAt: user.updatedAt,
  };
}

export function toPaginatedStaffResponse(page: Paginated<StaffAccountView>): PaginatedStaffResponseDto {
  return { ...page, data: page.data.map(toStaffResponse) };
}
