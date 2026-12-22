import { ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsDate, IsIn, IsOptional, IsUUID } from 'class-validator';
import { PaginationDto } from '#src/common/pagination/pagination.dto.js';
import { DATA_ACCESS_ACTIONS, type DataAccessAction } from '#src/modules/administration/compliance/models/data-access-log.model.js';

/** Lọc lịch sử truy cập dữ liệu cá nhân (Ticket 116 AC05, Q8): mọi điều kiện là AND, mới nhất trước. */
export class ListDataAccessLogsQueryDto extends PaginationDto {
  @ApiPropertyOptional({ format: 'uuid', example: '3f8b5c1e-2d4a-4b6c-9e7f-1a2b3c4d5e6f', description: 'Views made by this back-office account' })
  @IsOptional()
  @IsUUID()
  staffUserId?: string;

  @ApiPropertyOptional({ enum: DATA_ACCESS_ACTIONS, enumName: 'DataAccessAction', example: 'VIEW_ORDER' })
  @IsOptional()
  @IsIn(DATA_ACCESS_ACTIONS)
  action?: DataAccessAction;

  @ApiPropertyOptional({ format: 'uuid', example: '7a1c2e3d-4b5f-4a6e-8c9d-0e1f2a3b4c5d', description: 'Views of this customer account' })
  @IsOptional()
  @IsUUID()
  subjectUserId?: string;

  @ApiPropertyOptional({ format: 'uuid', example: '9b8a7c6d-5e4f-4a3b-8c2d-1e0f9a8b7c6d', description: 'Views of this order' })
  @IsOptional()
  @IsUUID()
  orderId?: string;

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
