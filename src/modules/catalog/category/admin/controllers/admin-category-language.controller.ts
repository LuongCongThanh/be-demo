import { Body, Controller, Get, Param, Patch } from '@nestjs/common';
import { ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Authorize } from '#src/security/authorization/permissions/authorize.decorator.js';
import { Permission } from '#src/security/contracts/permission.enum.js';
import { CurrentUser } from '#src/security/authentication/current-user.decorator.js';
import type { JwtPayload } from '#src/security/contracts/jwt-payload.js';
import { ApiErrorResponses } from '#src/common/swagger/api-error-responses.decorator.js';
import { API_TAGS } from '#src/common/swagger/api-tags.js';
import { CategoryLanguageService } from '#src/modules/catalog/category/services/category-language.service.js';
import { UpdateCategoryLanguageDto } from '#src/modules/catalog/category/admin/dto/localization/category-language.dto.js';
import { CategoryLanguageResponseDto } from '#src/modules/catalog/category/admin/dto/localization/category-language-response.dto.js';

@ApiTags(API_TAGS.ADMIN_CATEGORIES.name)
@Authorize(Permission.CATALOG_CATEGORY_VIEW)
@Controller('admin/languages')
export class AdminCategoryLanguageController {
  constructor(private readonly languages: CategoryLanguageService) {}

  @Get()
  @ApiOperation({ summary: 'List category content languages (STAFF/ADMIN)' })
  @ApiOkResponse({ type: [CategoryLanguageResponseDto] })
  @ApiErrorResponses(401, 403)
  list() {
    return this.languages.findAll();
  }

  @Patch(':locale')
  @Authorize(Permission.CATALOG_CATEGORY_MANAGE)
  @ApiOperation({ summary: 'Enable or disable a category content language (ADMIN only)' })
  @ApiOkResponse({ type: CategoryLanguageResponseDto })
  @ApiErrorResponses(400, 401, 403)
  update(@Param('locale') locale: string, @Body() dto: UpdateCategoryLanguageDto, @CurrentUser() user: JwtPayload) {
    return this.languages.setEnabled(locale, dto.enabled, user.sub);
  }
}
