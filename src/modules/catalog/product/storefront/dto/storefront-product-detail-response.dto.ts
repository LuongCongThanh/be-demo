import { ApiProperty } from '@nestjs/swagger';
import { StorefrontBespokeResponseDto } from '#src/modules/catalog/product/api/dto/bespoke-options-response.dto.js';
import { ImageResponseDto } from '#src/modules/catalog/product/api/dto/image-response.dto.js';
import { ReadyToWearResponseDto } from '#src/modules/catalog/product/api/dto/product-offering-response.dto.js';
import { SUIT_COMPONENT_TYPES, type SuitComponentType } from '#src/modules/catalog/product/models/suit.rules.js';
import { ProductResponseDto } from '#src/modules/catalog/product/api/dto/product-response.dto.js';
import { VariantResponseDto } from '#src/modules/catalog/product/api/dto/variant-response.dto.js';

/** Giá khuyến mãi đang hiệu lực của một Biến thể. */
export class ActiveSalePriceDto {
  @ApiProperty({ description: 'Integer VND', example: 159000 })
  price: number;

  @ApiProperty({ description: 'Exclusive end', format: 'date-time' })
  endsAt: Date;
}

/** Biến thể trên storefront: kèm Giá áp dụng (BR-PRC-03). `price` vẫn là Giá bán. */
export class StorefrontVariantResponseDto extends VariantResponseDto {
  @ApiProperty({ description: 'Sale price when one is active, else price; integer VND', example: 159000 })
  effectivePrice: number;

  @ApiProperty({ type: ActiveSalePriceDto, nullable: true, description: 'Active sale price, null when none' })
  salePrice: ActiveSalePriceDto | null;
}

/** Biến thể của một món Bộ vest: kèm còn hàng (không trả số tồn). */
export class SuitComponentVariantResponseDto extends StorefrontVariantResponseDto {
  @ApiProperty({ description: 'Available stock > 0' })
  inStock: boolean;
}

/** Một món đang bán của Bộ vest (US-104 AC5): Người mua chọn size từng món rồi thêm từng Biến thể vào Giỏ hàng. */
export class SuitComponentDetailResponseDto {
  @ApiProperty({ enum: SUIT_COMPONENT_TYPES, enumName: 'SuitComponentType' })
  garmentType: SuitComponentType;

  @ApiProperty({ format: 'uuid' })
  id: string;

  @ApiProperty()
  name: string;

  @ApiProperty()
  slug: string;

  @ApiProperty({ type: ReadyToWearResponseDto, description: 'Effective price range and stock of this component' })
  readyToWear: ReadyToWearResponseDto;

  @ApiProperty({ type: [SuitComponentVariantResponseDto], description: 'ACTIVE variants with effective price' })
  variants: SuitComponentVariantResponseDto[];
}

export class StorefrontProductDetailResponseDto extends ProductResponseDto {
  @ApiProperty({ type: StorefrontBespokeResponseDto })
  declare bespoke: StorefrontBespokeResponseDto;

  @ApiProperty({ type: [StorefrontVariantResponseDto], description: 'ACTIVE variants only' })
  variants: StorefrontVariantResponseDto[];

  @ApiProperty({ type: [ImageResponseDto], description: 'Images grouped by color via colorId, ordered by sortOrder' })
  images: ImageResponseDto[];

  @ApiProperty({
    type: [SuitComponentDetailResponseDto],
    description: 'Suit only: components on sale, added to the cart one variant each; [] when ready-to-wear is off or invalid, and for other products',
  })
  suitComponents: SuitComponentDetailResponseDto[];
}
