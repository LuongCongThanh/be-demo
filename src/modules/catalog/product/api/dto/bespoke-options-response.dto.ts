import { ApiProperty } from '@nestjs/swagger';
import { FabricResponseDto } from '#src/modules/catalog/fabric/api/dto/fabric-response.dto.js';
import { Fit } from '#src/modules/catalog/product/models/product.model.js';
import { BespokeResponseDto } from '#src/modules/catalog/product/api/dto/product-offering-response.dto.js';
import { StyleOptionResponseDto } from '#src/modules/catalog/style-option/api/dto/style-option-response.dto.js';

/** Tuỳ chọn May đo trên web theo Loại trang phục (BR-CAT-25.1); chỉ mục đang hiện, không có số mét. */
export class BespokeOptionsResponseDto {
  @ApiProperty({ type: [FabricResponseDto], description: "Visible fabrics of the product's list" })
  fabrics: FabricResponseDto[];

  @ApiProperty({ enum: Fit, enumName: 'Fit', isArray: true, nullable: true, description: 'null when the product has no garment type' })
  fits: Fit[] | null;

  @ApiProperty({ type: [StyleOptionResponseDto], nullable: true, description: 'Visible lapel styles; jackets and suits only, else null' })
  lapelStyles: StyleOptionResponseDto[] | null;

  @ApiProperty({ type: [StyleOptionResponseDto], nullable: true, description: 'Visible collar styles; shirts only, else null' })
  collarStyles: StyleOptionResponseDto[] | null;
}

/** May đo trong chi tiết công khai: thêm tuỳ chọn (US-104 AC4); `options` là `null` khi May đo tắt. */
export class StorefrontBespokeResponseDto extends BespokeResponseDto {
  @ApiProperty({ type: BespokeOptionsResponseDto, nullable: true })
  options: BespokeOptionsResponseDto | null;
}
