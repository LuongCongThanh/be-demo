import { ApiProperty } from '@nestjs/swagger';
import { ProductResponseDto } from '#src/modules/catalog/product/api/dto/product-response.dto.js';

/**
 * Một dòng trong danh sách storefront. Bốn trường giá là giá danh sách dùng để lọc và sắp: Hàng có sẵn khi đang bán (Biến
 * thể ACTIVE, Bộ vest là tổng các món), không có thì Giá từ của May đo, giảm 0 (BR-CAT-27, ticket 122 Q1).
 */
export class ProductListItemResponseDto extends ProductResponseDto {
  @ApiProperty({
    description:
      'List price used by price filters and sorts, integer VND: lowest Effective price of ready-to-wear (a suit sums its components), else the bespoke price from',
    example: 159000,
  })
  minPrice: number;

  @ApiProperty({
    description: 'Highest Effective price of ready-to-wear (a suit sums its components), else the bespoke price from; integer VND',
    example: 249000,
  })
  maxPrice: number;

  @ApiProperty({
    description:
      'Lowest regular Price of ready-to-wear (a suit sums its components), else the bespoke price from; show it struck through when above minPrice',
    example: 199000,
  })
  minRegularPrice: number;

  @ApiProperty({
    description:
      'Largest current discount among ready-to-wear variants (a suit: of its components), whole percent rounded down; 0 when none or bespoke only',
    example: 20,
  })
  maxDiscountPercent: number;

  @ApiProperty({
    nullable: true,
    type: String,
    description: 'Card image: a primary image (any color) first, else the first image; null when none',
  })
  imageUrl: string | null;
}
