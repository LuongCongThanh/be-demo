import { ApiProperty } from '@nestjs/swagger';
import { PaginationMetaDto } from '#src/common/pagination/pagination-meta.dto.js';
import { SETTING_KEYS } from '#src/modules/administration/settings/models/setting-keys.js';

export class SettingResponseDto {
  @ApiProperty({ enum: SETTING_KEYS, example: 'shipping.free_threshold' })
  key: string;

  @ApiProperty({ example: 500_000, description: 'Whole VND; the default until an Admin edits it' })
  value: number;

  @ApiProperty({ type: String, format: 'date-time', nullable: true, description: 'null while the value is the default' })
  updatedAt: Date | null;

  @ApiProperty({ type: String, format: 'uuid', nullable: true, description: 'Admin who edited it last; null while the value is the default' })
  updatedBy: string | null;
}

export class SettingChangeDto {
  @ApiProperty({ example: 'shipping.free_threshold' })
  key: string;

  @ApiProperty({ type: Number, nullable: true, example: 500_000, description: 'null when the edit kept the same value' })
  before: number | null;

  @ApiProperty({ type: Number, nullable: true, example: 800_000, description: 'null when the edit kept the same value' })
  after: number | null;

  @ApiProperty({ type: String, format: 'uuid', nullable: true })
  actorUserId: string | null;

  @ApiProperty({ format: 'date-time' })
  changedAt: Date;
}

export class PaginatedSettingChangesResponseDto {
  @ApiProperty({ type: [SettingChangeDto] })
  data: SettingChangeDto[];

  @ApiProperty({ type: PaginationMetaDto })
  meta: PaginationMetaDto;
}
