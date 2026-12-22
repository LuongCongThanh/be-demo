import { ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsDate, IsOptional, IsString, IsUUID, MaxLength } from 'class-validator';
import { PaginationDto } from '#src/common/pagination/pagination.dto.js';

/** Lọc audit log (Ticket 89 AC10, Q11): mọi điều kiện là AND, mới nhất trước. */
export class ListAuditLogsQueryDto extends PaginationDto {
  @ApiPropertyOptional({ format: 'uuid', example: '3f8b5c1e-2d4a-4b6c-9e7f-1a2b3c4d5e6f', description: 'Rows written by this account' })
  @IsOptional()
  @IsUUID()
  actorUserId?: string;

  @ApiPropertyOptional({ example: 'product', description: 'Exact entity type, e.g. product, variant, category, voucher, setting' })
  @IsOptional()
  @IsString()
  @MaxLength(64)
  entityType?: string;

  @ApiPropertyOptional({ example: 'shipping.free_threshold', description: 'Exact entity id: a uuid, a locale or a setting key' })
  @IsOptional()
  @IsString()
  @MaxLength(255)
  entityId?: string;

  @ApiPropertyOptional({ format: 'date-time', example: '2026-12-01T00:00:00.000Z', description: 'Inclusive start of createdAt' })
  @IsOptional()
  @Type(() => Date)
  @IsDate()
  from?: Date;

  @ApiPropertyOptional({ format: 'date-time', example: '2027-01-01T00:00:00.000Z', description: 'Exclusive end of createdAt' })
  @IsOptional()
  @Type(() => Date)
  @IsDate()
  to?: Date;
}
