import { ApiProperty } from '@nestjs/swagger';
import { ProductResponseDto } from '#src/modules/catalog/product/api/dto/product-response.dto.js';
import { VariantResponseDto } from '#src/modules/catalog/product/api/dto/variant-response.dto.js';
import { ImageResponseDto } from '#src/modules/catalog/product/api/dto/image-response.dto.js';
import { SuitComponentResponseDto } from '#src/modules/catalog/product/admin/dto/set-suit-components.dto.js';
import { BespokeResponseDto } from '#src/modules/catalog/product/api/dto/product-offering-response.dto.js';

/** May đo trong chi tiết Back-office: thêm danh sách Vải (BR-CAT-25.2), kể cả Vải ẩn đã có. */
export class AdminBespokeResponseDto extends BespokeResponseDto {
  @ApiProperty({
    type: [String],
    format: 'uuid',
    description: 'Fabrics a buyer can choose, hidden ones included; set with PUT /admin/products/:id/fabrics',
  })
  fabricIds: string[];
}

export class ProductDetailResponseDto extends ProductResponseDto {
  @ApiProperty({ type: AdminBespokeResponseDto })
  declare bespoke: AdminBespokeResponseDto;

  @ApiProperty({
    type: [VariantResponseDto],
    description: 'Storefront: ACTIVE variants only. Back-office: every variant.',
  })
  variants: VariantResponseDto[];

  @ApiProperty({ type: [ImageResponseDto], description: 'Images grouped by color via colorId, ordered by sortOrder' })
  images: ImageResponseDto[];

  @ApiProperty({
    type: [SuitComponentResponseDto],
    description: 'Components of a suit, set with PUT /admin/products/:id/suit-components; [] for other products',
  })
  suitComponents: SuitComponentResponseDto[];
}
