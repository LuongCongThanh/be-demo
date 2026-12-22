import { Body, Controller, Param, ParseUUIDPipe, Patch, Post } from '@nestjs/common';
import { ApiCreatedResponse, ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { ApiErrorResponses } from '#src/common/swagger/api-error-responses.decorator.js';
import { API_TAGS } from '#src/common/swagger/api-tags.js';
import { ImageStorage } from '#src/infrastructure/storage/storage.port.js';
import { Authorize } from '#src/security/authorization/permissions/authorize.decorator.js';
import { Permission } from '#src/security/contracts/permission.enum.js';
import { PresignFabricImageDto, SetFabricImageDto } from '#src/modules/catalog/fabric/admin/dto/fabric-image.dto.js';
import { FabricResponseDto } from '#src/modules/catalog/fabric/api/dto/fabric-response.dto.js';
import { toFabricResponse } from '#src/modules/catalog/fabric/api/mappers/fabric.mapper.js';
import { FabricImageService } from '#src/modules/catalog/fabric/services/fabric-image.service.js';
import { PresignedImageUploadResponseDto } from '#src/modules/catalog/product/api/dto/presigned-image-upload-response.dto.js';
import { CurrentUser } from '#src/security/authentication/current-user.decorator.js';
import type { JwtPayload } from '#src/security/contracts/jwt-payload.js';

/** Ảnh của Vải: presign rồi PATCH key đã tải, như ảnh Danh mục (Q11). */
@ApiTags(API_TAGS.ADMIN_FABRICS.name)
@Authorize(Permission.CATALOG_PRODUCT_OPTION_MANAGE)
@Controller('admin/fabrics/:id/image')
export class AdminFabricImageController {
  constructor(
    private readonly images: FabricImageService,
    private readonly storage: ImageStorage,
  ) {}

  @Post('presign')
  @ApiOperation({ summary: 'Sign a fabric image upload (ADMIN only)' })
  @ApiCreatedResponse({ type: PresignedImageUploadResponseDto })
  @ApiErrorResponses(400, 401, 403, [404, 'Fabric not found'], 503)
  presign(@Param('id', ParseUUIDPipe) id: string, @Body() _dto: PresignFabricImageDto) {
    return this.images.presign(id);
  }

  @Patch()
  @ApiOperation({ summary: 'Attach an uploaded fabric image, or clear it with null (ADMIN only)' })
  @ApiOkResponse({ type: FabricResponseDto })
  @ApiErrorResponses(400, 401, 403, [404, 'Fabric not found'], 422, 503)
  async set(@Param('id', ParseUUIDPipe) id: string, @Body() dto: SetFabricImageDto, @CurrentUser() user: JwtPayload) {
    return toFabricResponse(await this.images.set(id, dto.storageKey, user.sub), this.storage);
  }
}
