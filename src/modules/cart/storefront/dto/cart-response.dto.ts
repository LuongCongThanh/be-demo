import { ApiProperty } from '@nestjs/swagger';

export class CartItemResponseDto {
  @ApiProperty({ format: 'uuid' })
  id: string;

  @ApiProperty({ format: 'uuid' })
  variantId: string;

  @ApiProperty()
  sku: string;

  @ApiProperty()
  productName: string;

  @ApiProperty({ minimum: 1, maximum: 10 })
  quantity: number;

  @ApiProperty({ description: 'Price before any Sale Price; integer VND' })
  regularPrice: number;

  @ApiProperty({ description: 'Running Sale Price, else the regular price; integer VND' })
  unitPrice: number;

  @ApiProperty({ description: 'unitPrice × quantity; integer VND' })
  lineTotal: number;

  @ApiProperty({ description: 'The unit price differs from the price when the line was added' })
  priceChanged: boolean;
}

export class CartResponseDto {
  @ApiProperty({ format: 'uuid' })
  id: string;

  @ApiProperty({
    type: String,
    nullable: true,
    description: 'Guest cart session; send it back in the cart session request header. Null for a Customer cart.',
  })
  sessionId: string | null;

  @ApiProperty({ enum: ['ACTIVE', 'CHECKED_OUT', 'MERGED'] })
  status: string;

  @ApiProperty({
    type: String,
    format: 'date-time',
    nullable: true,
    description: 'Guest cart expiry; null for a Customer cart',
  })
  expiresAt: Date | null;

  @ApiProperty({ type: [CartItemResponseDto] })
  items: CartItemResponseDto[];

  @ApiProperty({ description: 'Sum of the line totals; integer VND' })
  subtotal: number;
}

export class CartMergeWarningResponseDto {
  @ApiProperty({ format: 'uuid' })
  variantId: string;

  @ApiProperty({ enum: ['Variant unavailable', 'Quantity capped'] })
  reason: string;

  @ApiProperty({ minimum: 0 })
  quantity: number;
}

export class CartMergeResponseDto extends CartResponseDto {
  @ApiProperty({ type: [CartMergeWarningResponseDto] })
  warnings: CartMergeWarningResponseDto[];
}
