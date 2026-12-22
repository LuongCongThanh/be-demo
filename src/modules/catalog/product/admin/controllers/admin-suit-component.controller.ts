import { Body, Controller, Param, ParseUUIDPipe, Put } from '@nestjs/common';
import { ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { ApiErrorResponses } from '#src/common/swagger/api-error-responses.decorator.js';
import { API_TAGS } from '#src/common/swagger/api-tags.js';
import { Authorize } from '#src/security/authorization/permissions/authorize.decorator.js';
import { Permission } from '#src/security/contracts/permission.enum.js';
import { SetSuitComponentsDto, SuitComponentsResponseDto } from '#src/modules/catalog/product/admin/dto/set-suit-components.dto.js';
import { AdminSuitService } from '#src/modules/catalog/product/services/admin-suit.service.js';
import { CurrentUser } from '#src/security/authentication/current-user.decorator.js';
import type { JwtPayload } from '#src/security/contracts/jwt-payload.js';

/** Món của Bộ vest (BR-CAT-26.2, ADR 0020), ghi chỉ ADMIN; đọc qua chi tiết Sản phẩm (`suitComponents`). */
@ApiTags(API_TAGS.ADMIN_PRODUCTS.name)
@Authorize(Permission.CATALOG_PRODUCT_VIEW)
@Controller('admin/products/:id/suit-components')
export class AdminSuitComponentController {
  constructor(private readonly suits: AdminSuitService) {}

  @Put()
  @Authorize(Permission.CATALOG_PRODUCT_MANAGE)
  @ApiOperation({ summary: "Replace a suit's components: a jacket, trousers and an optional waistcoat of the same gender (ADMIN only)" })
  @ApiOkResponse({ type: SuitComponentsResponseDto })
  @ApiErrorResponses(
    [400, 'Not a suit, unknown product, wrong garment type or count, another gender, or an ACTIVE suit would lose its last valid offering'],
    401,
    403,
    [404, 'Product not found'],
  )
  async set(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: SetSuitComponentsDto,
    @CurrentUser() user: JwtPayload,
  ): Promise<SuitComponentsResponseDto> {
    return { components: await this.suits.setComponents(id, dto.productIds, user.sub) };
  }
}
