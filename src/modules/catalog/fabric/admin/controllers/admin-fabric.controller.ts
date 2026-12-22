import { Body, Controller, Delete, Get, HttpCode, Param, ParseUUIDPipe, Patch, Post } from '@nestjs/common';
import { ApiCreatedResponse, ApiNoContentResponse, ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { ApiErrorResponses } from '#src/common/swagger/api-error-responses.decorator.js';
import { API_TAGS } from '#src/common/swagger/api-tags.js';
import { ImageStorage } from '#src/infrastructure/storage/storage.port.js';
import { Authorize } from '#src/security/authorization/permissions/authorize.decorator.js';
import { Permission } from '#src/security/contracts/permission.enum.js';
import { CreateFabricDto } from '#src/modules/catalog/fabric/admin/dto/create-fabric.dto.js';
import { UpdateFabricDto } from '#src/modules/catalog/fabric/admin/dto/update-fabric.dto.js';
import { FabricResponseDto } from '#src/modules/catalog/fabric/api/dto/fabric-response.dto.js';
import { toFabricResponse } from '#src/modules/catalog/fabric/api/mappers/fabric.mapper.js';
import { FabricService } from '#src/modules/catalog/fabric/services/fabric.service.js';
import { CurrentUser } from '#src/security/authentication/current-user.decorator.js';
import type { JwtPayload } from '#src/security/contracts/jwt-payload.js';

/** Back-office Vải (BR-CAT-24, Q5): đọc STAFF + ADMIN (kể cả Vải ẩn), ghi chỉ ADMIN. */
@ApiTags(API_TAGS.ADMIN_FABRICS.name)
@Authorize(Permission.CATALOG_PRODUCT_OPTION_VIEW)
@Controller('admin/fabrics')
export class AdminFabricController {
  constructor(
    private readonly service: FabricService,
    private readonly storage: ImageStorage,
  ) {}

  @Get()
  @ApiOperation({ summary: 'List every fabric including hidden ones (STAFF/ADMIN)' })
  @ApiOkResponse({ type: [FabricResponseDto] })
  @ApiErrorResponses(401, 403)
  async list() {
    return (await this.service.list()).map((fabric) => toFabricResponse(fabric, this.storage));
  }

  @Get(':id')
  @ApiOperation({ summary: 'Read one fabric (STAFF/ADMIN)' })
  @ApiOkResponse({ type: FabricResponseDto })
  @ApiErrorResponses(400, 401, 403, [404, 'Fabric not found'])
  async findOne(@Param('id', ParseUUIDPipe) id: string) {
    return toFabricResponse(await this.service.findOrFail(id), this.storage);
  }

  @Post()
  @Authorize(Permission.CATALOG_PRODUCT_OPTION_MANAGE)
  @ApiOperation({ summary: 'Create a fabric with a visible palette color (ADMIN only)' })
  @ApiCreatedResponse({ type: FabricResponseDto })
  @ApiErrorResponses(400, 401, 403, [409, 'Fabric code already exists'])
  async create(@Body() dto: CreateFabricDto, @CurrentUser() user: JwtPayload) {
    return toFabricResponse(await this.service.create(dto, user.sub), this.storage);
  }

  @Patch(':id')
  @Authorize(Permission.CATALOG_PRODUCT_OPTION_MANAGE)
  @ApiOperation({ summary: 'Edit or hide a fabric; the code is immutable (ADMIN only)' })
  @ApiOkResponse({ type: FabricResponseDto })
  @ApiErrorResponses(400, 401, 403, [404, 'Fabric not found'])
  async update(@Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateFabricDto, @CurrentUser() user: JwtPayload) {
    return toFabricResponse(await this.service.update(id, dto, user.sub), this.storage);
  }

  @Delete(':id')
  @HttpCode(204)
  @Authorize(Permission.CATALOG_PRODUCT_OPTION_MANAGE)
  @ApiOperation({ summary: 'Delete a fabric no product lists; a used fabric can only be hidden (ADMIN only)' })
  @ApiNoContentResponse()
  @ApiErrorResponses(400, 401, 403, [404, 'Fabric not found'], [409, 'Fabric is used by a product'])
  async remove(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() user: JwtPayload) {
    await this.service.remove(id, user.sub);
  }
}
