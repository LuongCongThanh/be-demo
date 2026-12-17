import { Controller, Get, Param, ParseUUIDPipe } from '@nestjs/common';
import { ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { ApiErrorResponses } from '#src/common/swagger/api-error-responses.decorator.js';
import { API_TAGS } from '#src/common/swagger/api-tags.js';
import { SizeChartService } from '#src/modules/catalog/size-chart/services/size-chart.service.js';
import { StorefrontSizeChartResponseDto } from '#src/modules/catalog/size-chart/api/dto/size-chart-response.dto.js';

/** Storefront — công khai: Bảng số đo theo Loại trang phục và Giới tính của một Sản phẩm, không có size ẩn. */
@ApiTags(API_TAGS.STOREFRONT_PRODUCTS.name)
@Controller('products')
export class SizeChartController {
  constructor(private readonly service: SizeChartService) {}

  @Get(':id/size-chart')
  @ApiOperation({ summary: 'Get the size chart of an ACTIVE product by its garment type and gender (public)' })
  @ApiOkResponse({ type: StorefrontSizeChartResponseDto })
  @ApiErrorResponses(400, [404, 'Product not found, or it has no garment type or is a SUIT'])
  async getProductChart(@Param('id', ParseUUIDPipe) id: string): Promise<StorefrontSizeChartResponseDto> {
    const { garmentType, gender, columns, rows } = await this.service.getProductChart(id);
    return {
      garmentType,
      gender,
      columns: [...columns],
      rows: rows.map(({ sizeId, code, name, values }) => ({ sizeId, code, name, values })),
    };
  }
}
