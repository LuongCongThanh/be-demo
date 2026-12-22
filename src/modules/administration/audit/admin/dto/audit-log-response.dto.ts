import { ApiProperty } from '@nestjs/swagger';
import { PaginationMetaDto } from '#src/common/pagination/pagination-meta.dto.js';

export class AuditLogResponseDto {
  @ApiProperty({ format: 'uuid' })
  id: string;

  @ApiProperty({ type: String, format: 'uuid', nullable: true, description: 'null for writes made outside the HTTP API (CLI)' })
  actorUserId: string | null;

  @ApiProperty({ example: 'product.update' })
  action: string;

  @ApiProperty({ example: 'product' })
  entityType: string;

  @ApiProperty({ example: '3f8b5c1e-2d4a-4b6c-9e7f-1a2b3c4d5e6f', description: 'A uuid, a locale or a setting key' })
  entityId: string;

  @ApiProperty({ type: Object, nullable: true, description: 'Changed fields before the write; the whole record on delete' })
  before: unknown;

  @ApiProperty({ type: Object, nullable: true, description: 'Changed fields after the write; the whole record on create' })
  after: unknown;

  @ApiProperty({ type: String, nullable: true })
  reason: string | null;

  @ApiProperty({ type: String, nullable: true })
  requestId: string | null;

  @ApiProperty({ format: 'date-time' })
  createdAt: Date;
}

export class PaginatedAuditLogsResponseDto {
  @ApiProperty({ type: [AuditLogResponseDto] })
  data: AuditLogResponseDto[];

  @ApiProperty({ type: PaginationMetaDto })
  meta: PaginationMetaDto;
}
