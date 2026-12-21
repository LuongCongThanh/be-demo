import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsIn, IsInt, IsNotEmpty, IsString, MaxLength, Min, ValidateIf } from 'class-validator';
import { ADJUSTMENT_REASONS, type AdjustmentReason } from '#src/modules/inventory/models/inventory.model.js';

export class AdjustInventoryDto {
  @ApiProperty({ example: 10, description: 'Non-zero integer; positive with RECEIPT is a stock receipt' })
  @IsInt()
  delta: number;

  @ApiProperty({ enum: ADJUSTMENT_REASONS, enumName: 'InventoryAdjustmentReason', example: 'RECEIPT' })
  @IsIn(ADJUSTMENT_REASONS)
  reason: AdjustmentReason;

  @ApiPropertyOptional({ maxLength: 500, example: 'Gift for a partner', description: 'Required when reason is OTHER' })
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @ValidateIf((dto: AdjustInventoryDto) => dto.reason === 'OTHER' || dto.note !== undefined)
  @IsString()
  @IsNotEmpty()
  @MaxLength(500)
  note?: string;
}

export class CreateStockCountDto {
  @ApiProperty({ example: 48 })
  @IsInt()
  @Min(0)
  physicalCount: number;
}

export class InventoryLevelResponseDto {
  @ApiProperty({ example: 12, description: 'Stock (Tồn kho): sold units are already deducted' })
  stockQuantity: number;

  @ApiProperty({ example: 2 })
  reservedQuantity: number;

  @ApiProperty({ example: 10, description: 'Stock minus active reservations (BR-INV-02)' })
  availableQuantity: number;

  @ApiProperty({ example: 10, description: 'Largest allowed decrease (BR-INV-11)' })
  maximumDecrease: number;
}

export class StockCountResponseDto {
  @ApiProperty({ format: 'uuid' })
  id: string;

  @ApiProperty({ format: 'uuid' })
  variantId: string;

  @ApiProperty({ format: 'uuid' })
  actorUserId: string;

  @ApiProperty({ example: 48 })
  physicalCount: number;

  @ApiProperty({ example: 45 })
  onShelfAtCount: number;

  @ApiProperty({ example: 3 })
  awaitingAtCount: number;

  @ApiProperty({ example: 0 })
  discrepancy: number;

  @ApiProperty({ type: String, format: 'date-time', nullable: true })
  confirmedAt: Date | null;

  @ApiProperty({ type: String, format: 'date-time' })
  createdAt: Date;
}
