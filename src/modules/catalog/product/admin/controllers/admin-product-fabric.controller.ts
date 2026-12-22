import { Body, Controller, Param, ParseUUIDPipe, Put } from '@nestjs/common';
import { ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { ApiErrorResponses } from '#src/common/swagger/api-error-responses.decorator.js';
import { API_TAGS } from '#src/common/swagger/api-tags.js';
import { Authorize } from '#src/security/authorization/permissions/authorize.decorator.js';
import { Permission } from '#src/security/contracts/permission.enum.js';
import { ProductFabricsResponseDto, SetProductFabricsDto } from '#src/modules/catalog/product/admin/dto/set-product-fabrics.dto.js';
import { AdminProductFabricService } from '#src/modules/catalog/product/services/admin-product-fabric.service.js';
import { CurrentUser } from '#src/security/authentication/current-user.decorator.js';
import type { JwtPayload } from '#src/security/contracts/jwt-payload.js';

/** Danh sách Vải chọn được của Sản phẩm May đo (BR-CAT-25.2, Q5), ghi chỉ ADMIN; đọc qua chi tiết Sản phẩm (`bespoke.fabricIds`). */
@ApiTags(API_TAGS.ADMIN_PRODUCTS.name)
@Authorize(Permission.CATALOG_PRODUCT_VIEW)
@Controller('admin/products/:id/fabrics')
export class AdminProductFabricController {
  constructor(private readonly productFabrics: AdminProductFabricService) {}

  @Put()
  @Authorize(Permission.CATALOG_PRODUCT_MANAGE)
  @ApiOperation({ summary: "Replace a product's fabric list; new fabrics must be visible (ADMIN only)" })
  @ApiOkResponse({ type: ProductFabricsResponseDto })
  @ApiErrorResponses([400, 'Unknown or hidden fabric, or an ACTIVE product would lose its last valid offering'], 401, 403, [404, 'Product not found'])
  async set(@Param('id', ParseUUIDPipe) id: string, @Body() dto: SetProductFabricsDto, @CurrentUser() user: JwtPayload) {
    return { fabricIds: await this.productFabrics.setFabrics(id, dto.fabricIds, user.sub) };
  }
}
