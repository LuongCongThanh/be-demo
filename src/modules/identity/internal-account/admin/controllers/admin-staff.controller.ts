import { Body, Controller, Get, HttpCode, HttpStatus, Param, ParseUUIDPipe, Patch, Post, Query } from '@nestjs/common';
import { ApiCreatedResponse, ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Authorize } from '#src/security/authorization/permissions/authorize.decorator.js';
import { Permission } from '#src/security/contracts/permission.enum.js';
import { ApiErrorResponses } from '#src/common/swagger/api-error-responses.decorator.js';
import { API_TAGS } from '#src/common/swagger/api-tags.js';
import { CurrentUser } from '#src/security/authentication/current-user.decorator.js';
import type { JwtPayload } from '#src/security/contracts/jwt-payload.js';
import { PaginationDto } from '#src/common/pagination/pagination.dto.js';
import { InternalAccountService } from '#src/modules/identity/internal-account/application/internal-account.service.js';
import {
  toPaginatedStaffResponse,
  toStaffResponse,
} from '#src/modules/identity/internal-account/admin/mappers/staff-response.mapper.js';
import { CreateStaffDto } from '#src/modules/identity/internal-account/admin/dto/create-staff.dto.js';
import { UpdateStaffDto } from '#src/modules/identity/internal-account/admin/dto/update-staff.dto.js';
import { StaffResponseDto } from '#src/modules/identity/internal-account/admin/dto/staff-response.dto.js';
import { PaginatedStaffResponseDto } from '#src/modules/identity/internal-account/admin/dto/paginated-staff-response.dto.js';

@ApiTags(API_TAGS.ADMIN_STAFF.name)
@Authorize(Permission.ADMINISTRATION_INTERNAL_ACCOUNT_VIEW)
@Controller('admin/staff')
export class AdminStaffController {
  constructor(private readonly internalAccounts: InternalAccountService) {}

  @Get()
  @ApiOperation({ summary: 'List staff accounts, newest first (requires ADMINISTRATION_INTERNAL_ACCOUNT_VIEW)' })
  @ApiOkResponse({ type: PaginatedStaffResponseDto })
  @ApiErrorResponses(400, 401, 403)
  async findAll(@Query() { page, limit }: PaginationDto) {
    return toPaginatedStaffResponse(await this.internalAccounts.findAllStaff(page, limit));
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get one staff account with its roles (requires ADMINISTRATION_INTERNAL_ACCOUNT_VIEW)' })
  @ApiOkResponse({ type: StaffResponseDto })
  @ApiErrorResponses(400, 401, 403, [404, 'Staff account not found'])
  async findOne(@Param('id', ParseUUIDPipe) id: string) {
    return toStaffResponse(await this.internalAccounts.findOneStaff(id));
  }

  @Post()
  @Authorize(Permission.ADMINISTRATION_INTERNAL_ACCOUNT_MANAGE)
  @ApiOperation({
    summary: 'Create a staff account with an initial password (requires ADMINISTRATION_INTERNAL_ACCOUNT_MANAGE)',
  })
  @ApiCreatedResponse({ type: StaffResponseDto })
  @ApiErrorResponses(400, 401, 403, [409, 'Email is already in use'])
  async create(@Body() dto: CreateStaffDto, @CurrentUser() user: JwtPayload) {
    return toStaffResponse(await this.internalAccounts.createStaff(dto, user.sub));
  }

  @Patch(':id')
  @Authorize(Permission.ADMINISTRATION_INTERNAL_ACCOUNT_MANAGE)
  @ApiOperation({ summary: 'Rename a staff account (requires ADMINISTRATION_INTERNAL_ACCOUNT_MANAGE)' })
  @ApiOkResponse({ type: StaffResponseDto })
  @ApiErrorResponses(400, 401, 403, [404, 'Staff account not found'])
  async rename(@Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateStaffDto, @CurrentUser() user: JwtPayload) {
    return toStaffResponse(await this.internalAccounts.renameStaff(id, dto.name, user.sub));
  }

  @Post(':id/disable')
  @Authorize(Permission.ADMINISTRATION_INTERNAL_ACCOUNT_MANAGE)
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary:
      'Disable a staff account and end all its sessions immediately; idempotent (requires ADMINISTRATION_INTERNAL_ACCOUNT_MANAGE)',
  })
  @ApiOkResponse({ type: StaffResponseDto })
  @ApiErrorResponses(400, 401, 403, [404, 'Staff account not found'])
  async disable(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() user: JwtPayload) {
    return toStaffResponse(await this.internalAccounts.disableStaff(id, user.sub));
  }

  @Post(':id/enable')
  @Authorize(Permission.ADMINISTRATION_INTERNAL_ACCOUNT_MANAGE)
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Re-enable a disabled staff account; idempotent (requires ADMINISTRATION_INTERNAL_ACCOUNT_MANAGE)',
  })
  @ApiOkResponse({ type: StaffResponseDto })
  @ApiErrorResponses(400, 401, 403, [404, 'Staff account not found'])
  async enable(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() user: JwtPayload) {
    return toStaffResponse(await this.internalAccounts.enableStaff(id, user.sub));
  }
}
