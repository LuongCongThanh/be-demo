import { Body, Controller, Delete, Get, HttpCode, HttpStatus, Param, ParseUUIDPipe, Put } from '@nestjs/common';
import { ApiNoContentResponse, ApiOkResponse, ApiOperation, ApiParam, ApiTags } from '@nestjs/swagger';
import { Authorize } from '#src/security/authorization/permissions/authorize.decorator.js';
import { Permission } from '#src/security/contracts/permission.enum.js';
import { ApiErrorResponses } from '#src/common/swagger/api-error-responses.decorator.js';
import { API_TAGS } from '#src/common/swagger/api-tags.js';
import { CHART_GARMENT_TYPES, CHART_GENDERS } from '#src/modules/catalog/size-chart/models/size-chart.model.js';
import { SizeChartService } from '#src/modules/catalog/size-chart/services/size-chart.service.js';
import { UpsertSizeChartRowDto } from '#src/modules/catalog/size-chart/admin/dto/upsert-size-chart-row.dto.js';
import { SizeChartResponseDto } from '#src/modules/catalog/size-chart/api/dto/size-chart-response.dto.js';
import { CurrentUser } from '#src/security/authentication/current-user.decorator.js';
import type { JwtPayload } from '#src/security/contracts/jwt-payload.js';

/** Bảng số đo (BR-CAT-23): đọc cho STAFF + ADMIN (kể cả size ẩn), sửa từng dòng size chỉ ADMIN. */
@ApiTags(API_TAGS.ADMIN_SIZE_CHARTS.name)
@ApiParam({ name: 'garmentType', enum: CHART_GARMENT_TYPES })
@ApiParam({ name: 'gender', enum: CHART_GENDERS })
@Authorize(Permission.CATALOG_PRODUCT_OPTION_VIEW)
@Controller('admin/size-charts/:garmentType/:gender')
export class AdminSizeChartController {
  constructor(private readonly service: SizeChartService) {}

  @Get()
  @ApiOperation({ summary: 'Read the size chart of a garment type and gender, hidden sizes included (STAFF/ADMIN)' })
  @ApiOkResponse({ type: SizeChartResponseDto })
  @ApiErrorResponses([400, 'SUIT or a gender other than MEN/WOMEN has no size chart'], 401, 403)
  getChart(@Param('garmentType') garmentType: string, @Param('gender') gender: string) {
    return this.service.getChart(garmentType, gender);
  }

  @Put('sizes/:sizeId')
  @Authorize(Permission.CATALOG_PRODUCT_OPTION_MANAGE)
  @ApiOperation({ summary: 'Set every measurement of one size row, hidden sizes included; returns the chart (ADMIN only)' })
  @ApiOkResponse({ type: SizeChartResponseDto })
  @ApiErrorResponses([400, 'Missing or extra column, or a value that is not a positive multiple of 0.5 cm'], 401, 403, [404, 'Size not found'])
  upsertRow(
    @Param('garmentType') garmentType: string,
    @Param('gender') gender: string,
    @Param('sizeId', ParseUUIDPipe) sizeId: string,
    @Body() dto: UpsertSizeChartRowDto,
    @CurrentUser() user: JwtPayload,
  ) {
    return this.service.upsertRow(garmentType, gender, sizeId, dto.values, user.sub);
  }

  @Delete('sizes/:sizeId')
  @Authorize(Permission.CATALOG_PRODUCT_OPTION_MANAGE)
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Remove one size row from the size chart (ADMIN only)' })
  @ApiNoContentResponse()
  @ApiErrorResponses(400, 401, 403, [404, 'The size has no row in this chart'])
  async deleteRow(
    @Param('garmentType') garmentType: string,
    @Param('gender') gender: string,
    @Param('sizeId', ParseUUIDPipe) sizeId: string,
    @CurrentUser() user: JwtPayload,
  ) {
    await this.service.deleteRow(garmentType, gender, sizeId, user.sub);
  }
}
