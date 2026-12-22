import { Body, Controller, Delete, Get, HttpCode, Param, ParseUUIDPipe, Patch, Post, type Type } from '@nestjs/common';
import { ApiCreatedResponse, ApiNoContentResponse, ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { ApiErrorResponses } from '#src/common/swagger/api-error-responses.decorator.js';
import { API_TAGS } from '#src/common/swagger/api-tags.js';
import { ImageStorage } from '#src/infrastructure/storage/storage.port.js';
import { Authorize } from '#src/security/authorization/permissions/authorize.decorator.js';
import { Permission } from '#src/security/contracts/permission.enum.js';
import { PresignedImageUploadResponseDto } from '#src/modules/catalog/product/api/dto/presigned-image-upload-response.dto.js';
import { CreateStyleOptionDto } from '#src/modules/catalog/style-option/admin/dto/create-style-option.dto.js';
import { PresignStyleOptionImageDto, SetStyleOptionImageDto } from '#src/modules/catalog/style-option/admin/dto/style-option-image.dto.js';
import { UpdateStyleOptionDto } from '#src/modules/catalog/style-option/admin/dto/update-style-option.dto.js';
import { StyleOptionResponseDto } from '#src/modules/catalog/style-option/api/dto/style-option-response.dto.js';
import { toStyleOptionResponse } from '#src/modules/catalog/style-option/api/mappers/style-option.mapper.js';
import { StyleOptionKind } from '#src/modules/catalog/style-option/models/style-option.model.js';
import { StyleOptionImageService } from '#src/modules/catalog/style-option/services/style-option-image.service.js';
import { StyleOptionService } from '#src/modules/catalog/style-option/services/style-option.service.js';
import { CurrentUser } from '#src/security/authentication/current-user.decorator.js';
import type { JwtPayload } from '#src/security/contracts/jwt-payload.js';

/**
 * Routes Admin của một loại kiểu (Q15: một bảng `style_options`, hai route riêng). Đọc STAFF + ADMIN (kể cả mục ẩn),
 * ghi chỉ ADMIN (Q5). `label` là tên trong mô tả Swagger, ví dụ `lapel style`; `className` đặt tên class để operationId của
 * Swagger (`<Class>_<method>`) không trùng giữa hai route.
 */
function adminStyleOptionController(kind: StyleOptionKind, path: string, label: string, className: string): Type<unknown> {
  @ApiTags(API_TAGS.ADMIN_STYLE_OPTIONS.name)
  @Authorize(Permission.CATALOG_PRODUCT_OPTION_VIEW)
  @Controller(path)
  class AdminStyleOptionController {
    constructor(
      readonly styles: StyleOptionService,
      readonly images: StyleOptionImageService,
      readonly storage: ImageStorage,
    ) {}

    @Get()
    @ApiOperation({ summary: `List every ${label} including hidden ones (STAFF/ADMIN)` })
    @ApiOkResponse({ type: [StyleOptionResponseDto] })
    @ApiErrorResponses(401, 403)
    async list() {
      return (await this.styles.list(kind)).map((style) => toStyleOptionResponse(style, this.storage));
    }

    @Post()
    @Authorize(Permission.CATALOG_PRODUCT_OPTION_MANAGE)
    @ApiOperation({ summary: `Create a ${label} (ADMIN only)` })
    @ApiCreatedResponse({ type: StyleOptionResponseDto })
    @ApiErrorResponses(400, 401, 403)
    async create(@Body() dto: CreateStyleOptionDto, @CurrentUser() user: JwtPayload) {
      return toStyleOptionResponse(await this.styles.create(kind, dto, user.sub), this.storage);
    }

    @Patch(':id')
    @Authorize(Permission.CATALOG_PRODUCT_OPTION_MANAGE)
    @ApiOperation({ summary: `Rename or hide a ${label} (ADMIN only)` })
    @ApiOkResponse({ type: StyleOptionResponseDto })
    @ApiErrorResponses(400, 401, 403, 404)
    async update(@Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateStyleOptionDto, @CurrentUser() user: JwtPayload) {
      return toStyleOptionResponse(await this.styles.update(kind, id, dto, user.sub), this.storage);
    }

    @Delete(':id')
    @HttpCode(204)
    @Authorize(Permission.CATALOG_PRODUCT_OPTION_MANAGE)
    @ApiOperation({ summary: `Delete a ${label} (ADMIN only)` })
    @ApiNoContentResponse()
    @ApiErrorResponses(400, 401, 403, 404)
    async remove(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() user: JwtPayload) {
      await this.styles.remove(kind, id, user.sub);
    }

    @Post(':id/image/presign')
    @Authorize(Permission.CATALOG_PRODUCT_OPTION_MANAGE)
    @ApiOperation({ summary: `Sign a model photo upload for a ${label} (ADMIN only)` })
    @ApiCreatedResponse({ type: PresignedImageUploadResponseDto })
    @ApiErrorResponses(400, 401, 403, 404, 503)
    presign(@Param('id', ParseUUIDPipe) id: string, @Body() _dto: PresignStyleOptionImageDto) {
      return this.images.presign(kind, id);
    }

    @Patch(':id/image')
    @Authorize(Permission.CATALOG_PRODUCT_OPTION_MANAGE)
    @ApiOperation({ summary: `Attach an uploaded model photo to a ${label}, or clear it with null (ADMIN only)` })
    @ApiOkResponse({ type: StyleOptionResponseDto })
    @ApiErrorResponses(400, 401, 403, 404, 422, 503)
    async setImage(@Param('id', ParseUUIDPipe) id: string, @Body() dto: SetStyleOptionImageDto, @CurrentUser() user: JwtPayload) {
      return toStyleOptionResponse(await this.images.set(kind, id, dto.storageKey, user.sub), this.storage);
    }
  }
  Object.defineProperty(AdminStyleOptionController, 'name', { value: className });
  return AdminStyleOptionController;
}

/** Kiểu ve của Áo vest và Bộ vest May đo (BR-CAT-25.3). */
export const AdminLapelStyleController = adminStyleOptionController(
  StyleOptionKind.LAPEL,
  'admin/lapel-styles',
  'lapel style',
  'AdminLapelStyleController',
);

/** Kiểu cổ của Sơ mi May đo (BR-CAT-25.3). */
export const AdminCollarStyleController = adminStyleOptionController(
  StyleOptionKind.COLLAR,
  'admin/collar-styles',
  'collar style',
  'AdminCollarStyleController',
);
