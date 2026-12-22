import { Body, Controller, Get, Param, Patch, Query } from '@nestjs/common';
import { ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { ApiErrorResponses } from '#src/common/swagger/api-error-responses.decorator.js';
import { API_TAGS } from '#src/common/swagger/api-tags.js';
import { PaginationDto } from '#src/common/pagination/pagination.dto.js';
import { Authorize } from '#src/security/authorization/permissions/authorize.decorator.js';
import { CurrentUser } from '#src/security/authentication/current-user.decorator.js';
import type { JwtPayload } from '#src/security/contracts/jwt-payload.js';
import { Permission } from '#src/security/contracts/permission.enum.js';
import { SettingsService } from '#src/modules/administration/settings/services/settings.service.js';
import { UpdateSettingDto } from '#src/modules/administration/settings/admin/dto/update-setting.dto.js';
import { PaginatedSettingChangesResponseDto, SettingResponseDto } from '#src/modules/administration/settings/admin/dto/setting-response.dto.js';

/** Cấu hình vận hành (US-1002, Ticket 89): chỉ Admin có hai Quyền `ADMINISTRATION_SETTINGS_*`. */
@ApiTags(API_TAGS.ADMIN_SETTINGS.name)
@Controller('admin/settings')
export class AdminSettingsController {
  constructor(private readonly settings: SettingsService) {}

  @Get()
  @Authorize(Permission.ADMINISTRATION_SETTINGS_VIEW)
  @ApiOperation({ summary: 'List the fallback shipping fee, free shipping threshold and COD limit, each at its default until edited' })
  @ApiOkResponse({ type: [SettingResponseDto] })
  @ApiErrorResponses(401, 403)
  list(): Promise<SettingResponseDto[]> {
    return this.settings.list();
  }

  @Get('history')
  @Authorize(Permission.ADMINISTRATION_SETTINGS_VIEW)
  @ApiOperation({ summary: 'List settings edits newest first, with the value before and after, the Admin and the time' })
  @ApiOkResponse({ type: PaginatedSettingChangesResponseDto })
  @ApiErrorResponses(400, 401, 403)
  history(@Query() { page, limit }: PaginationDto): Promise<PaginatedSettingChangesResponseDto> {
    return this.settings.history(page, limit);
  }

  @Patch(':key')
  @Authorize(Permission.ADMINISTRATION_SETTINGS_MANAGE)
  @ApiOperation({ summary: 'Set one setting; it applies to checkout quotes made afterwards, older quotes are refused 409 when placed' })
  @ApiOkResponse({ type: SettingResponseDto })
  @ApiErrorResponses([400, 'Unknown setting key, or a value that is not a whole number of VND from 0'], 401, 403)
  update(@Param('key') key: string, @Body() dto: UpdateSettingDto, @CurrentUser() user: JwtPayload): Promise<SettingResponseDto> {
    return this.settings.update(key, dto.value, user.sub);
  }
}
