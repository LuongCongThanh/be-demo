import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import { IsDate, IsIn, IsNotEmpty, IsOptional, IsString, Matches, MaxLength } from 'class-validator';
import { PaginationMetaDto } from '#src/common/pagination/pagination-meta.dto.js';
import { PaginationDto } from '#src/common/pagination/pagination.dto.js';
import { RefundReason, RefundStatus } from '#src/modules/returns-refunds/models/refund.model.js';

const GATEWAYS = ['VNPAY', 'MOMO'] as const;
const trimmed = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value);

export class ListRefundsQueryDto extends PaginationDto {
  @ApiPropertyOptional({ enum: RefundStatus, enumName: 'RefundStatus', example: RefundStatus.REQUESTED })
  @IsOptional()
  @IsIn(Object.values(RefundStatus))
  status?: RefundStatus;

  @ApiPropertyOptional({ enum: RefundReason, enumName: 'RefundReason', example: RefundReason.UNEXPECTED_PAYMENT })
  @IsOptional()
  @IsIn(Object.values(RefundReason))
  reason?: RefundReason;
}

/** Không có trường số tài khoản đầy đủ hay tên chủ tài khoản: gửi lên bị từ chối 400 (ADR 0018). */
export class RecordRefundDto {
  @ApiPropertyOptional({ example: 'VNP14226112', maxLength: 100, description: 'Refund reference of the gateway; online refunds only' })
  @IsOptional()
  @Transform(trimmed)
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  gatewayRefundRef?: string;

  @ApiPropertyOptional({ example: 'FT27001123456', maxLength: 100, description: 'Bank transfer reference; COD refunds only' })
  @IsOptional()
  @Transform(trimmed)
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  bankTransferRef?: string;

  @ApiPropertyOptional({ example: '6789', description: 'Last 4 digits of the receiving account; COD refunds only, never the full number' })
  @IsOptional()
  @IsString()
  @Matches(/^[0-9]{4}$/)
  receivingAccountLast4?: string;

  @ApiProperty({ format: 'date-time', example: '2027-01-01T03:00:00.000Z', description: 'When the money was sent back; not in the future' })
  @Type(() => Date)
  @IsDate()
  refundedAt!: Date;
}

export class RefundDto {
  @ApiProperty({ format: 'uuid' })
  id: string;

  @ApiProperty({ format: 'uuid' })
  orderId: string;

  @ApiProperty({ example: 'FS2612-7K3QZD' })
  orderNumber: string;

  @ApiProperty({ type: String, format: 'uuid', nullable: true })
  returnId: string | null;

  @ApiProperty({ enum: RefundReason, enumName: 'RefundReason' })
  reason: RefundReason;

  @ApiProperty({ description: 'VND' })
  amount: number;

  @ApiProperty({ enum: RefundStatus, enumName: 'RefundStatus' })
  status: RefundStatus;

  @ApiProperty({ enum: GATEWAYS, enumName: 'PaymentGateway', nullable: true, description: 'Gateway to refund at; null for a COD order' })
  gateway: string | null;

  @ApiProperty({ type: String, nullable: true, description: 'Reference of the original payment at the gateway' })
  gatewayTxnRef: string | null;

  @ApiProperty({ type: String, nullable: true })
  gatewayRefundRef: string | null;

  @ApiProperty({ type: String, nullable: true })
  bankTransferRef: string | null;

  @ApiProperty({ type: String, nullable: true })
  receivingAccountLast4: string | null;

  @ApiProperty({ type: Date, nullable: true })
  refundedAt: Date | null;

  @ApiProperty()
  createdAt: Date;
}

export class PaginatedRefundsResponseDto {
  @ApiProperty({ type: [RefundDto] })
  data: RefundDto[];

  @ApiProperty({ type: PaginationMetaDto })
  meta: PaginationMetaDto;
}
