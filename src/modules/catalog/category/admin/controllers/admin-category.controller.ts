import { Body, Controller, Delete, Get, HttpCode, HttpStatus, Param, ParseUUIDPipe, Patch, Post, Query } from '@nestjs/common';
import { ApiCreatedResponse, ApiNoContentResponse, ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { ImageStorage } from '#src/infrastructure/storage/storage.port.js';
import { adminCategory } from '#src/modules/catalog/category/admin/mappers/category-response.mapper.js';
import { Authorize } from '#src/security/authorization/permissions/authorize.decorator.js';
import { Permission } from '#src/security/contracts/permission.enum.js';
import { CurrentUser } from '#src/security/authentication/current-user.decorator.js';
import type { JwtPayload } from '#src/security/contracts/jwt-payload.js';
import { ApiErrorResponses } from '#src/common/swagger/api-error-responses.decorator.js';
import { API_TAGS } from '#src/common/swagger/api-tags.js';
import { AdminCategoryService } from '#src/modules/catalog/category/services/admin-category.service.js';
import { AdminCategoryTranslationService } from '#src/modules/catalog/category/services/admin-category-translation.service.js';
import { CreateCategoryDto } from '#src/modules/catalog/category/admin/dto/category/create-category.dto.js';
import { UpdateCategoryDto } from '#src/modules/catalog/category/admin/dto/category/update-category.dto.js';
import { PaginationDto } from '#src/common/pagination/pagination.dto.js';
import { CategoryResponseDto } from '#src/modules/catalog/category/admin/dto/category/category-response.dto.js';
import { PaginatedCategoryResponseDto } from '#src/modules/catalog/category/admin/dto/category/paginated-category-response.dto.js';
import { UpdateCategoryTranslationDto } from '#src/modules/catalog/category/admin/dto/category/update-category-translation.dto.js';
import { CategoryTranslationResponseDto } from '#src/modules/catalog/category/admin/dto/category/category-translation-response.dto.js';

/** Back-office: đọc cho STAFF + ADMIN (kể cả danh mục ẩn), ghi chỉ ADMIN. */
@ApiTags(API_TAGS.ADMIN_CATEGORIES.name)
@Authorize(Permission.CATALOG_CATEGORY_VIEW)
@Controller('admin/categories')
export class AdminCategoryController {
  constructor(
    private readonly service: AdminCategoryService,
    private readonly translationService: AdminCategoryTranslationService,
    private readonly storage: ImageStorage,
  ) {}

  @Get()
  @ApiOperation({ summary: 'List every category flat, including hidden ones (paginated, STAFF/ADMIN)' })
  @ApiOkResponse({ type: PaginatedCategoryResponseDto })
  @ApiErrorResponses(400, 401, 403)
  async findAll(@Query() pagination: PaginationDto) {
    const result = await this.service.findAll(pagination);
    return { ...result, data: result.data.map((c) => adminCategory(c, this.storage)) };
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get any category by id, including hidden ones (STAFF/ADMIN)' })
  @ApiOkResponse({ type: CategoryResponseDto })
  @ApiErrorResponses(400, 401, 403, [404, 'Category not found'])
  async findOne(@Param('id', ParseUUIDPipe) id: string) {
    return adminCategory(await this.service.findOne(id), this.storage);
  }

  @Post()
  @Authorize(Permission.CATALOG_CATEGORY_MANAGE)
  @ApiOperation({ summary: 'Create a category, optionally under a parent (ADMIN only)' })
  @ApiCreatedResponse({ type: CategoryResponseDto })
  @ApiErrorResponses(
    400,
    401,
    403,
    [404, 'Parent category not found'],
    [409, 'Category name already exists, or the parent holds products (reassign them first)'],
  )
  async create(@Body() dto: CreateCategoryDto, @CurrentUser() user: JwtPayload) {
    return adminCategory(await this.service.create(dto, user.sub), this.storage);
  }

  @Patch(':id')
  @Authorize(Permission.CATALOG_CATEGORY_MANAGE)
  @ApiOperation({
    summary: 'Update a category: rename (stable slug), move to another parent or root, reorder, hide (ADMIN only)',
  })
  @ApiOkResponse({ type: CategoryResponseDto })
  @ApiErrorResponses(
    [400, 'Invalid body or the move would create a cycle'],
    401,
    403,
    [404, 'Category or parent not found'],
    [409, 'Category content changed concurrently, or the new parent holds products (reassign them first)'],
  )
  async update(@Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateCategoryDto, @CurrentUser() user: JwtPayload) {
    return adminCategory(await this.service.update(id, dto, user.sub), this.storage);
  }

  @Post(':id/translation/retry')
  @Authorize(Permission.CATALOG_CATEGORY_MANAGE)
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Queue a fresh English translation, replacing an override on success (ADMIN only)' })
  @ApiOkResponse({ type: CategoryResponseDto })
  @ApiErrorResponses(400, 401, 403, 404)
  async retryTranslation(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() user: JwtPayload) {
    return adminCategory(await this.translationService.retryTranslation(id, user.sub), this.storage);
  }

  @Get(':id/translations')
  @ApiOperation({ summary: 'List category translations by locale (STAFF/ADMIN)' })
  @ApiOkResponse({ type: CategoryTranslationResponseDto, isArray: true })
  @ApiErrorResponses(400, 401, 403, 404)
  translations(@Param('id', ParseUUIDPipe) id: string) {
    return this.translationService.listTranslations(id);
  }

  @Patch(':id/translations/:locale')
  @Authorize(Permission.CATALOG_CATEGORY_MANAGE)
  @ApiOperation({ summary: 'Set a manual category translation or request retranslation (ADMIN only)' })
  @ApiOkResponse({ type: CategoryTranslationResponseDto })
  @ApiErrorResponses(400, 401, 403, 404)
  updateTranslation(
    @Param('id', ParseUUIDPipe) id: string,
    @Param('locale') locale: string,
    @Body() dto: UpdateCategoryTranslationDto,
    @CurrentUser() user: JwtPayload,
  ) {
    return this.translationService.updateTranslation(id, locale, dto.name, user.sub);
  }

  @Post(':id/translations/:locale/retry')
  @Authorize(Permission.CATALOG_CATEGORY_MANAGE)
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Retry one category locale translation (ADMIN only)' })
  @ApiOkResponse({ type: CategoryTranslationResponseDto })
  @ApiErrorResponses(400, 401, 403, 404)
  retryLocaleTranslation(@Param('id', ParseUUIDPipe) id: string, @Param('locale') locale: string, @CurrentUser() user: JwtPayload) {
    return this.translationService.retryLocaleTranslation(id, locale, user.sub);
  }

  @Delete(':id')
  @Authorize(Permission.CATALOG_CATEGORY_MANAGE)
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Delete an empty leaf category (409 while it has subcategories or products, ADMIN only)' })
  @ApiNoContentResponse({ description: 'Deleted' })
  @ApiErrorResponses(400, 401, 403, [404, 'Category not found'], [409, 'Category still has subcategories or products'])
  remove(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() user: JwtPayload) {
    return this.service.remove(id, user.sub);
  }
}
