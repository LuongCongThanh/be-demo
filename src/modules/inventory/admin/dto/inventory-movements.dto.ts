import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsDate, IsIn, IsOptional, IsUUID } from 'class-validator';
import { PaginationDto } from '#src/common/pagination/pagination.dto.js';
import { PaginationMetaDto } from '#src/common/pagination/pagination-meta.dto.js';
import {
  ADJUSTMENT_REASONS,
  INVENTORY_MOVEMENT_TYPES,
  type AdjustmentReason,
  type InventoryMovementType,
} from '#src/modules/inventory/models/inventory.model.js';

export class InventoryMovementsQueryDto extends PaginationDto {
  @ApiPropertyOptional({ format: 'uuid', example: '3f8b5c1e-2d4a-4b6c-9e7f-1a2b3c4d5e6f' })
  @IsOptional()
  @IsUUID()
  variantId?: string;

  @ApiPropertyOptional({ format: 'date-time', example: '2026-12-01T00:00:00.000Z', description: 'Inclusive start' })
  @IsOptional()
  @Type(() => Date)
  @IsDate()
  from?: Date;

  @ApiPropertyOptional({ format: 'date-time', example: '2027-01-01T00:00:00.000Z', description: 'Exclusive end' })
  @IsOptional()
  @Type(() => Date)
  @IsDate()
  to?: Date;

  @ApiPropertyOptional({ enum: INVENTORY_MOVEMENT_TYPES, enumName: 'InventoryMovementType', example: 'SALE' })
  @IsOptional()
  @IsIn(INVENTORY_MOVEMENT_TYPES)
  type?: InventoryMovementType;
}

export class InventoryMovementDto {
  @ApiProperty({ format: 'uuid' })
  id: string;

  @ApiProperty({ type: String, format: 'date-time' })
  createdAt: Date;

  @ApiProperty({ format: 'uuid' })
  variantId: string;

  @ApiProperty({ type: String, nullable: true, example: 'SHIRT-WHT-M' })
  sku: string | null;

  @ApiProperty({ enum: INVENTORY_MOVEMENT_TYPES, enumName: 'InventoryMovementType' })
  type: InventoryMovementType;

  @ApiProperty({ example: -2 })
  quantityDelta: number;

  @ApiProperty({ example: 12 })
  beforeQuantity: number;

  @ApiProperty({ example: 10 })
  afterQuantity: number;

  @ApiProperty({ enum: ADJUSTMENT_REASONS, enumName: 'InventoryAdjustmentReason', nullable: true })
  reason: AdjustmentReason | null;

  @ApiProperty({ type: String, nullable: true })
  note: string | null;

  @ApiProperty({ type: String, format: 'uuid', nullable: true, description: 'Order of a SALE movement' })
  orderId: string | null;

  @ApiProperty({ type: String, format: 'uuid', nullable: true, description: 'Null for a movement the system created' })
  actorUserId: string | null;

  @ApiProperty({ type: String, nullable: true })
  actorName: string | null;
}

export class PaginatedInventoryMovementsDto {
  @ApiProperty({ type: [InventoryMovementDto] })
  data: InventoryMovementDto[];

  @ApiProperty({ type: PaginationMetaDto })
  meta: PaginationMetaDto;
}
