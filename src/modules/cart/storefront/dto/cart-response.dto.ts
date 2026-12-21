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

  @ApiProperty({ enum: ['ACTIVE', 'CHECKED_OUT'] })
  status: string;

  @ApiProperty({ type: [CartItemResponseDto] })
  items: CartItemResponseDto[];

  @ApiProperty({ description: 'Sum of the line totals; integer VND' })
  subtotal: number;
}
