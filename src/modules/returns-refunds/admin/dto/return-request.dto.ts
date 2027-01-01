import { ApiProperty } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  ArrayUnique,
  IsArray,
  IsBoolean,
  IsIn,
  IsInt,
  IsNotEmpty,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';
import { ReturnChannel, ReturnReason } from '#src/modules/returns-refunds/models/return.model.js';

const MAX_LINES = 100;
const MAX_QUANTITY = 1_000_000;

export class CreateReturnItemDto {
  @ApiProperty({ format: 'uuid', example: '3f8b5c1e-2d4a-4b6c-9e7f-1a2b3c4d5e6f', description: 'items[].id of the order detail' })
  @IsUUID()
  orderItemId!: string;

  @ApiProperty({ example: 1, minimum: 1, maximum: MAX_QUANTITY })
  @IsInt()
  @Min(1)
  @Max(MAX_QUANTITY)
  quantity!: number;
}

/** `requestedAt` không có ở đây: server đặt lúc nhận yêu cầu, không ghi lùi (BR-RET-01.3). */
export class CreateReturnDto {
  @ApiProperty({ enum: ReturnReason, enumName: 'ReturnReason', example: ReturnReason.DEFECTIVE })
  @IsIn(Object.values(ReturnReason))
  reason!: ReturnReason;

  @ApiProperty({ enum: ReturnChannel, enumName: 'ReturnChannel', example: ReturnChannel.HOTLINE, description: 'How the customer asked' })
  @IsIn(Object.values(ReturnChannel))
  channel!: ReturnChannel;

  @ApiProperty({
    type: [CreateReturnItemDto],
    minItems: 1,
    maxItems: MAX_LINES,
    example: [{ orderItemId: '3f8b5c1e-2d4a-4b6c-9e7f-1a2b3c4d5e6f', quantity: 1 }],
  })
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(MAX_LINES)
  @ArrayUnique((item: CreateReturnItemDto) => item?.orderItemId)
  @ValidateNested({ each: true })
  @Type(() => CreateReturnItemDto)
  items!: CreateReturnItemDto[];
}

export class UpdateReturnReasonDto {
  @ApiProperty({ enum: ReturnReason, enumName: 'ReturnReason', example: ReturnReason.WRONG_ITEM })
  @IsIn(Object.values(ReturnReason))
  reason!: ReturnReason;
}

export class UpdateReturnNotesDto {
  @ApiProperty({ example: 'Gửi lại 1 áo không đạt, khách trả phí ship', maxLength: 1000 })
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString()
  @IsNotEmpty()
  @MaxLength(1000)
  notes!: string;
}

export class ReturnItemDecisionDto {
  @ApiProperty({ format: 'uuid', example: '7c9e6679-7425-40de-944b-e07fc1f90ae7', description: 'items[].id of the return' })
  @IsUUID()
  returnItemId!: string;

  @ApiProperty({ example: 1, minimum: 0, description: 'From 0 to the returned quantity' })
  @IsInt()
  @Min(0)
  @Max(MAX_QUANTITY)
  quantityAccepted!: number;

  @ApiProperty({ example: true, description: 'Put the accepted quantity back in stock; false for defective or damaged goods' })
  @IsBoolean()
  restock!: boolean;
}

export class DecideReturnDto {
  @ApiProperty({
    type: [ReturnItemDecisionDto],
    description: 'Exactly one decision per item of the return',
    example: [{ returnItemId: '7c9e6679-7425-40de-944b-e07fc1f90ae7', quantityAccepted: 1, restock: true }],
  })
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(MAX_LINES)
  @ValidateNested({ each: true })
  @Type(() => ReturnItemDecisionDto)
  items!: ReturnItemDecisionDto[];
}
