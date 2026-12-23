import { Controller, Get, Param, Res } from '@nestjs/common';
import { ApiOkResponse, ApiOperation, ApiParam, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import type { Response } from 'express';
import { ApiErrorResponses } from '#src/common/swagger/api-error-responses.decorator.js';
import { API_TAGS } from '#src/common/swagger/api-tags.js';
import { ApiRateLimitStoreUnavailable } from '#src/infrastructure/rate-limit/api-rate-limit-store-unavailable.decorator.js';
import { AdministrativeUnitService } from '#src/modules/fulfillment/services/administrative-unit.service.js';
import { ProvinceResponseDto, WardResponseDto } from '#src/modules/fulfillment/storefront/dto/administrative-unit-response.dto.js';

// Danh mục chỉ đổi khi có migration mới: trình duyệt giữ 1 giờ, CDN giữ 1 ngày.
const CACHE_CONTROL = 'public, max-age=3600, s-maxage=86400';

/**
 * Danh mục địa chỉ giao hàng 2 cấp (BR-ORD-04), công khai. `Cache-Control` đặt sau khi service trả kết quả: `@Header`
 * gắn trước khi gọi handler nên response 404 cũng bị cache.
 */
@ApiTags(API_TAGS.STOREFRONT_PROVINCES.name)
@Controller('provinces')
@Throttle({ default: { limit: 120, ttl: 60_000 } })
export class ProvinceController {
  constructor(private readonly units: AdministrativeUnitService) {}

  @Get()
  @ApiOperation({ summary: 'List active provinces and cities in Vietnamese name order (public, cacheable)' })
  @ApiOkResponse({ type: [ProvinceResponseDto] })
  @ApiRateLimitStoreUnavailable()
  async listProvinces(@Res({ passthrough: true }) response: Response): Promise<ProvinceResponseDto[]> {
    const provinces = await this.units.listProvinces();
    response.setHeader('Cache-Control', CACHE_CONTROL);
    return provinces;
  }

  @Get(':code/wards')
  @ApiOperation({ summary: 'List active wards and communes of a province in Vietnamese name order (public, cacheable)' })
  @ApiParam({ name: 'code', description: 'Province code', example: '79' })
  @ApiOkResponse({ type: [WardResponseDto] })
  @ApiErrorResponses([404, 'Province not found or no longer active'])
  @ApiRateLimitStoreUnavailable()
  async listWards(@Param('code') code: string, @Res({ passthrough: true }) response: Response): Promise<WardResponseDto[]> {
    const wards = await this.units.listWards(code);
    response.setHeader('Cache-Control', CACHE_CONTROL);
    return wards;
  }
}
