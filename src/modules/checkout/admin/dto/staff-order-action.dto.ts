import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { ArrayMaxSize, ArrayMinSize, ArrayUnique, IsArray, IsIn, IsNotEmpty, IsOptional, IsString, IsUUID, MaxLength } from 'class-validator';
import { GoodsAtCancel, OrderStatus } from '#src/modules/checkout/models/checkout.model.js';

// Request và response của thao tác Staff ở cùng một file: DTO lồng nhau không import chéo giữa hai file.

export const BULK_ORDER_LIMIT = 100;

/** Lý do bắt buộc khi Quản lý shop huỷ (T7, T9, T14; US-604 AC1): lưu vào lịch sử trạng thái và audit. */
export class CancelOrderDto {
  @ApiProperty({ example: 'Khách đổi ý qua điện thoại', maxLength: 500 })
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString()
  @IsNotEmpty()
  @MaxLength(500)
  reason!: string;

  @ApiPropertyOptional({
    enum: GoodsAtCancel,
    enumName: 'GoodsAtCancel',
    description: 'Where the goods are. Required to cancel a SHIPPING order (T14), rejected for every other cancel',
  })
  @IsOptional()
  @IsIn(Object.values(GoodsAtCancel))
  goods?: GoodsAtCancel;
}

/** Một request cho nhiều đơn (US-602 AC2); mỗi đơn có kết quả riêng. */
export class BulkOrderActionDto {
  @ApiProperty({
    type: [String],
    format: 'uuid',
    minItems: 1,
    maxItems: BULK_ORDER_LIMIT,
    uniqueItems: true,
    example: ['3f8b5c1e-2d4a-4b6c-9e7f-1a2b3c4d5e6f'],
  })
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(BULK_ORDER_LIMIT)
  @ArrayUnique()
  @IsUUID('all', { each: true })
  orderIds!: string[];
}

export class BulkOrderErrorDto {
  @ApiProperty({ example: 409 })
  statusCode: number;

  @ApiPropertyOptional({ example: 'invalid_transition' })
  code?: string;

  @ApiProperty({ example: 'Order cannot move from CONFIRMED to CONFIRMED' })
  message: string;
}

export class BulkOrderResultDto {
  @ApiProperty({ format: 'uuid' })
  orderId: string;

  @ApiProperty({ description: 'Whether this order moved' })
  ok: boolean;

  @ApiPropertyOptional({ enum: OrderStatus, enumName: 'OrderStatus', description: 'New status when ok' })
  status?: OrderStatus;

  @ApiPropertyOptional({ type: BulkOrderErrorDto, description: 'Why this order did not move' })
  error?: BulkOrderErrorDto;
}

export class BulkOrderActionResponseDto {
  @ApiProperty({ type: [BulkOrderResultDto], description: 'One result per requested order, in request order' })
  results: BulkOrderResultDto[];
}
