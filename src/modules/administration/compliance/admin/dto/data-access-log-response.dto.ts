import { ApiProperty } from '@nestjs/swagger';
import { PaginationMetaDto } from '#src/common/pagination/pagination-meta.dto.js';
import { DATA_ACCESS_ACTIONS, type DataAccessAction } from '#src/modules/administration/compliance/models/data-access-log.model.js';

/** Một lượt xem dữ liệu cá nhân. Không trả HMAC số điện thoại hay IP (Ticket 116 Q8). */
export class DataAccessLogResponseDto {
  @ApiProperty({ format: 'uuid' })
  id: string;

  @ApiProperty({ format: 'uuid', description: 'The back-office account (shop manager or admin) who viewed the data' })
  staffUserId: string;

  @ApiProperty({ enum: DATA_ACCESS_ACTIONS, enumName: 'DataAccessAction' })
  action: DataAccessAction;

  @ApiProperty({
    type: String,
    format: 'uuid',
    nullable: true,
    description: 'The customer whose data was viewed; null for a phone search or a legacy order without account',
  })
  subjectUserId: string | null;

  @ApiProperty({ type: String, format: 'uuid', nullable: true, description: 'The viewed order; null unless action is VIEW_ORDER' })
  orderId: string | null;

  @ApiProperty({ format: 'date-time' })
  createdAt: Date;
}

export class PaginatedDataAccessLogsResponseDto {
  @ApiProperty({ type: [DataAccessLogResponseDto] })
  data: DataAccessLogResponseDto[];

  @ApiProperty({ type: PaginationMetaDto })
  meta: PaginationMetaDto;
}
