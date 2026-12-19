import { Controller, Get, Query } from '@nestjs/common';
import { ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { ApiErrorResponses } from '#src/common/swagger/api-error-responses.decorator.js';
import { API_TAGS } from '#src/common/swagger/api-tags.js';
import { ImageStorage } from '#src/infrastructure/storage/storage.port.js';
import { FabricResponseDto } from '#src/modules/catalog/fabric/api/dto/fabric-response.dto.js';
import { toFabricResponse } from '#src/modules/catalog/fabric/api/mappers/fabric.mapper.js';
import { FabricService } from '#src/modules/catalog/fabric/services/fabric.service.js';
import { ListFabricsQueryDto } from '#src/modules/catalog/fabric/storefront/dto/list-fabrics-query.dto.js';

/** Vải công khai (BR-CAT-24.2, 24.3): chỉ Vải đang hiện. */
@ApiTags(API_TAGS.STOREFRONT_FABRICS.name)
@Controller('fabrics')
export class FabricController {
  constructor(
    private readonly service: FabricService,
    private readonly storage: ImageStorage,
  ) {}

  @Get()
  @ApiOperation({ summary: 'List visible fabrics, filtered by season, pattern and color code (public)' })
  @ApiOkResponse({ type: [FabricResponseDto] })
  @ApiErrorResponses(400)
  async list(@Query() { season, pattern, color }: ListFabricsQueryDto) {
    return (await this.service.listVisible({ season, pattern, colorCode: color })).map((fabric) => toFabricResponse(fabric, this.storage));
  }
}
