import { ApiProperty } from '@nestjs/swagger';

/** Hàng có sẵn của một Sản phẩm (ADR 0019). */
export class ReadyToWearResponseDto {
  @ApiProperty()
  enabled: boolean;

  @ApiProperty({
    nullable: true,
    type: Number,
    description: 'Lowest price among ACTIVE variants, integer VND; null when disabled, not loaded or no variants',
  })
  minPrice: number | null;

  @ApiProperty({
    nullable: true,
    type: Number,
    description: 'Highest price among ACTIVE variants, integer VND; null when disabled, not loaded or no variants',
  })
  maxPrice: number | null;

  @ApiProperty({
    nullable: true,
    type: Boolean,
    description: 'At least one ACTIVE variant has available stock; null when ready-to-wear is disabled or not computed (no out-of-stock label then)',
  })
  inStock: boolean | null;
}

/** May đo của một Sản phẩm (ADR 0019). */
export class BespokeResponseDto {
  @ApiProperty()
  enabled: boolean;

  @ApiProperty({ nullable: true, type: Number, description: 'Starting price, integer VND; null when not set' })
  priceFrom: number | null;
}

export class ProductOfferingsResponseDto {
  @ApiProperty({ type: ReadyToWearResponseDto })
  readyToWear: ReadyToWearResponseDto;

  @ApiProperty({ type: BespokeResponseDto })
  bespoke: BespokeResponseDto;
}
