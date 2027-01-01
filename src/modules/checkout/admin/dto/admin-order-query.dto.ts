import { ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsDate, IsIn, IsOptional, IsString, IsUUID, MaxLength } from 'class-validator';
import { PaginationDto } from '#src/common/pagination/pagination.dto.js';
import { OrderStatus, PaymentMethod } from '#src/modules/checkout/models/checkout.model.js';
import { OrderFlagType } from '#src/modules/checkout/models/order-flag.model.js';

export class ListAdminOrdersQueryDto extends PaginationDto {
  @ApiPropertyOptional({ enum: OrderStatus, enumName: 'OrderStatus', example: OrderStatus.PLACED })
  @IsOptional()
  @IsIn(Object.values(OrderStatus))
  status?: OrderStatus;

  @ApiPropertyOptional({ enum: PaymentMethod, enumName: 'PaymentMethod', example: PaymentMethod.COD })
  @IsOptional()
  @IsIn(Object.values(PaymentMethod))
  paymentMethod?: PaymentMethod;

  @ApiPropertyOptional({ format: 'date-time', example: '2026-12-01T00:00:00.000Z', description: 'Inclusive start of placedAt' })
  @IsOptional()
  @Type(() => Date)
  @IsDate()
  from?: Date;

  @ApiPropertyOptional({ format: 'date-time', example: '2027-01-01T00:00:00.000Z', description: 'Exclusive end of placedAt' })
  @IsOptional()
  @Type(() => Date)
  @IsDate()
  to?: Date;

  @ApiPropertyOptional({ example: 'FS2612-7K3QZD', description: 'Exact order number (any case) or exact contact phone' })
  @IsOptional()
  @IsString()
  @MaxLength(100)
  q?: string;

  @ApiPropertyOptional({ format: 'uuid', example: '3f8b5c1e-2d4a-4b6c-9e7f-1a2b3c4d5e6f', description: 'Orders of this customer account' })
  @IsOptional()
  @IsUUID()
  customerId?: string;

  @ApiPropertyOptional({ enum: OrderFlagType, enumName: 'OrderFlagType', description: 'Orders with an unresolved flag of this type' })
  @IsOptional()
  @IsIn(Object.values(OrderFlagType))
  flag?: OrderFlagType;

  @ApiPropertyOptional({
    enum: ['true'],
    example: 'true',
    description: 'Only orders whose goods wait to go back to stock: returned to sender, or cancelled while shipping before leaving the warehouse',
  })
  @IsOptional()
  @IsIn(['true'])
  awaitingRestock?: 'true';
}
