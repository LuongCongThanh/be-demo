import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import { IsInt, IsOptional, IsString, MaxLength, Min } from 'class-validator';
import { PaginationDto } from '#src/common/pagination/pagination.dto.js';
import { PaginationMetaDto } from '#src/common/pagination/pagination-meta.dto.js';

export class InventoryListQueryDto extends PaginationDto {
  @ApiPropertyOptional({ maxLength: 100, example: 'ao so mi', description: 'Part of the SKU or the product name; case and accents ignored' })
  @IsOptional()
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString()
  @MaxLength(100)
  q?: string;

  @ApiPropertyOptional({
    minimum: 0,
    example: 5,
    description: 'Only Variants whose available quantity is below this number; omitted means no filter (US-702 AC2)',
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  availableBelow?: number;
}

export class InventoryVariantOptionDto {
  @ApiProperty({ format: 'uuid' })
  id: string;

  @ApiProperty({ example: 'M' })
  code: string;

  @ApiProperty({ example: 'M' })
  name: string;
}

export class InventoryStockRowDto {
  @ApiProperty({ format: 'uuid' })
  variantId: string;

  @ApiProperty({ example: 'SHIRT-WHT-M' })
  sku: string;

  @ApiProperty({ format: 'uuid' })
  productId: string;

  @ApiProperty({ example: 'Áo sơ mi trắng' })
  productName: string;

  @ApiProperty({ example: 'ACTIVE', description: 'Variant status' })
  status: string;

  @ApiProperty({ type: InventoryVariantOptionDto })
  size: InventoryVariantOptionDto;

  @ApiProperty({ type: InventoryVariantOptionDto })
  color: InventoryVariantOptionDto;

  @ApiProperty({ example: 12, description: 'Stock (Tồn kho)' })
  stockQuantity: number;

  @ApiProperty({ example: 2 })
  reservedQuantity: number;

  @ApiProperty({ example: 3, description: 'Sold, not yet handed over (BR-INV-10)' })
  awaitingDispatchQuantity: number;

  @ApiProperty({ example: 10, description: 'Stock minus active reservations, never negative (BR-INV-02)' })
  availableQuantity: number;
}

export class PaginatedInventoryStockDto {
  @ApiProperty({ type: [InventoryStockRowDto] })
  data: InventoryStockRowDto[];

  @ApiProperty({ type: PaginationMetaDto })
  meta: PaginationMetaDto;
}
