import { Body, Controller, Get, Param, Put, Query } from '@nestjs/common';
import { ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { ApiErrorResponses } from '#src/common/swagger/api-error-responses.decorator.js';
import { API_TAGS } from '#src/common/swagger/api-tags.js';
import { CurrentUser } from '#src/security/authentication/current-user.decorator.js';
import { Authorize } from '#src/security/authorization/permissions/authorize.decorator.js';
import type { JwtPayload } from '#src/security/contracts/jwt-payload.js';
import { Permission } from '#src/security/contracts/permission.enum.js';
import {
  ConfirmGhnWardMappingDto,
  GhnWardMappingDto,
  ListGhnWardMappingsQueryDto,
  PaginatedGhnWardMappingsResponseDto,
} from '#src/modules/checkout/admin/dto/ghn-ward-mapping.dto.js';
import { GhnWardMappingsService } from '#src/modules/checkout/services/ghn-ward-mappings.service.js';

/** Ánh xạ phường/xã sang GHN (US-1004, Ticket 129): chỉ Admin có hai Quyền `ADMINISTRATION_GHN_WARD_MAPPING_*`. */
@ApiTags(API_TAGS.ADMIN_GHN_WARD_MAPPINGS.name)
@Controller('admin/ghn-ward-mappings')
export class AdminGhnWardMappingsController {
  constructor(private readonly wardMappings: GhnWardMappingsService) {}

  @Get()
  @Authorize(Permission.ADMINISTRATION_GHN_WARD_MAPPING_VIEW)
  @ApiOperation({
    summary: 'List wards with their GHN mapping and the orders flagged for a missing one, most affected first; unmapped=true for gaps only',
  })
  @ApiOkResponse({ type: PaginatedGhnWardMappingsResponseDto })
  @ApiErrorResponses(400, 401, 403)
  list(@Query() { unmapped, page, limit }: ListGhnWardMappingsQueryDto): Promise<PaginatedGhnWardMappingsResponseDto> {
    return this.wardMappings.list({ unmappedOnly: unmapped === 'true', page, limit });
  }

  @Put(':wardCode')
  @Authorize(Permission.ADMINISTRATION_GHN_WARD_MAPPING_MANAGE)
  @ApiOperation({ summary: 'Map a ward to a GHN ward checked against the GHN catalogue; its flagged orders can then be handed over again' })
  @ApiOkResponse({ type: GhnWardMappingDto })
  @ApiErrorResponses(
    [400, 'Missing or invalid ids, or GHN has no such active ward in the province (code invalid_ghn_ward)'],
    401,
    403,
    [404, 'Ward not found'],
    [503, 'GHN is not configured, refused the request or did not answer; nothing is saved'],
  )
  confirm(@Param('wardCode') wardCode: string, @Body() dto: ConfirmGhnWardMappingDto, @CurrentUser() user: JwtPayload): Promise<GhnWardMappingDto> {
    return this.wardMappings.confirm(wardCode, dto, user.sub);
  }
}
