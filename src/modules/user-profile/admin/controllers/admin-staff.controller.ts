import { Body, Controller, Get, HttpCode, HttpStatus, Param, ParseUUIDPipe, Patch, Post, Query } from '@nestjs/common';
import { ApiCreatedResponse, ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Authorize } from '#src/security/authorization/permissions/authorize.decorator.js';
import { Permission } from '#src/security/contracts/permission.enum.js';
import { ApiErrorResponses } from '#src/common/swagger/api-error-responses.decorator.js';
import { API_TAGS } from '#src/common/swagger/api-tags.js';
import { CurrentUser } from '#src/security/authentication/current-user.decorator.js';
import type { JwtPayload } from '#src/security/contracts/jwt-payload.js';
import { PaginationDto } from '#src/common/pagination/pagination.dto.js';
import { StaffAccountService } from '#src/modules/user-profile/application/staff-account.service.js';
import { StaffInvitationService } from '#src/modules/user-profile/application/staff-invitation.service.js';
import { StaffStatusService } from '#src/modules/user-profile/application/staff-status.service.js';
import { toPaginatedStaffResponse, toStaffResponse } from '#src/modules/user-profile/admin/mappers/staff-response.mapper.js';
import { CreateStaffDto } from '#src/modules/user-profile/admin/dto/create-staff.dto.js';
import { UpdateStaffDto } from '#src/modules/user-profile/admin/dto/update-staff.dto.js';
import { DisableStaffDto } from '#src/modules/user-profile/admin/dto/disable-staff.dto.js';
import { StaffResponseDto } from '#src/modules/user-profile/admin/dto/staff-response.dto.js';
import { PaginatedStaffResponseDto } from '#src/modules/user-profile/admin/dto/paginated-staff-response.dto.js';

@ApiTags(API_TAGS.ADMIN_STAFF.name)
@Authorize(Permission.ADMINISTRATION_INTERNAL_ACCOUNT_VIEW)
@Controller('admin/staff')
export class AdminStaffController {
  constructor(
    private readonly staffAccounts: StaffAccountService,
    private readonly invitations: StaffInvitationService,
    private readonly statuses: StaffStatusService,
  ) {}

  @Get()
  @ApiOperation({ summary: 'List staff accounts with their latest invitation, newest first (requires ADMINISTRATION_INTERNAL_ACCOUNT_VIEW)' })
  @ApiOkResponse({ type: PaginatedStaffResponseDto })
  @ApiErrorResponses(400, 401, 403)
  async findAll(@Query() { page, limit }: PaginationDto) {
    return toPaginatedStaffResponse(await this.staffAccounts.findAllStaff(page, limit));
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get one staff account with its latest invitation (requires ADMINISTRATION_INTERNAL_ACCOUNT_VIEW)' })
  @ApiOkResponse({ type: StaffResponseDto })
  @ApiErrorResponses(400, 401, 403, [404, 'Staff account not found'])
  async findOne(@Param('id', ParseUUIDPipe) id: string) {
    return toStaffResponse(await this.staffAccounts.findOneStaff(id));
  }

  @Post()
  @Authorize(Permission.ADMINISTRATION_INTERNAL_ACCOUNT_MANAGE)
  @ApiOperation({
    summary:
      'Invite a staff member by email: creates a pending account without a password and emails a 24-hour invitation link (requires ADMINISTRATION_INTERNAL_ACCOUNT_MANAGE)',
  })
  @ApiCreatedResponse({ type: StaffResponseDto })
  @ApiErrorResponses(400, 401, 403, [409, 'Email is already in use'])
  async create(@Body() dto: CreateStaffDto, @CurrentUser() user: JwtPayload) {
    return toStaffResponse(await this.invitations.invite(dto.email, user.sub));
  }

  @Post(':id/invitations')
  @Authorize(Permission.ADMINISTRATION_INTERNAL_ACCOUNT_MANAGE)
  @ApiOperation({
    summary: 'Send a new invitation to a pending staff account; the previous link stops working (requires ADMINISTRATION_INTERNAL_ACCOUNT_MANAGE)',
  })
  @ApiCreatedResponse({ type: StaffResponseDto })
  @ApiErrorResponses(400, 401, 403, [404, 'Staff account not found'], [409, 'Only a pending staff account can be invited again'])
  async resendInvitation(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() user: JwtPayload) {
    return toStaffResponse(await this.invitations.resend(id, user.sub));
  }

  @Patch(':id')
  @Authorize(Permission.ADMINISTRATION_INTERNAL_ACCOUNT_MANAGE)
  @ApiOperation({
    summary:
      'Change the name and/or email of a staff account; a new email clears the password, ends every session and sends a new invitation (requires ADMINISTRATION_INTERNAL_ACCOUNT_MANAGE)',
  })
  @ApiOkResponse({ type: StaffResponseDto })
  @ApiErrorResponses(400, 401, 403, [404, 'Staff account not found'], [409, 'Email is already in use'])
  async update(@Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateStaffDto, @CurrentUser() user: JwtPayload) {
    return toStaffResponse(await this.staffAccounts.updateStaff(id, dto, user.sub));
  }

  @Post(':id/disable')
  @Authorize(Permission.ADMINISTRATION_INTERNAL_ACCOUNT_MANAGE)
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary:
      'Disable a staff account: ends all its sessions and pending invitation immediately; idempotent (requires ADMINISTRATION_INTERNAL_ACCOUNT_MANAGE)',
  })
  @ApiOkResponse({ type: StaffResponseDto })
  @ApiErrorResponses(400, 401, 403, [404, 'Staff account not found'])
  async disable(@Param('id', ParseUUIDPipe) id: string, @Body() dto: DisableStaffDto, @CurrentUser() user: JwtPayload) {
    return toStaffResponse(await this.statuses.disable(id, dto.reason, user.sub));
  }

  @Post(':id/enable')
  @Authorize(Permission.ADMINISTRATION_INTERNAL_ACCOUNT_MANAGE)
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary:
      'Re-enable a disabled staff account: ACTIVE when it has a password, otherwise PENDING (send a new invitation); idempotent (requires ADMINISTRATION_INTERNAL_ACCOUNT_MANAGE)',
  })
  @ApiOkResponse({ type: StaffResponseDto })
  @ApiErrorResponses(400, 401, 403, [404, 'Staff account not found'])
  async enable(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() user: JwtPayload) {
    return toStaffResponse(await this.statuses.enable(id, user.sub));
  }
}
