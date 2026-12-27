import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsIn, IsInt, IsOptional, Max, Min } from 'class-validator';
import { PaginationMetaDto } from '#src/common/pagination/pagination-meta.dto.js';
import { PaginationDto } from '#src/common/pagination/pagination.dto.js';

const MAX_INT = 2_147_483_647;

export class ListGhnWardMappingsQueryDto extends PaginationDto {
  // Giữ chuỗi: đổi sang boolean bằng `Boolean('false')` cho ra `true`.
  @ApiPropertyOptional({
    enum: ['true', 'false'],
    example: 'true',
    description: 'true: only wards without a GHN mapping; otherwise every active ward',
  })
  @IsOptional()
  @IsIn(['true', 'false'])
  unmapped?: 'true' | 'false';
}

export class ConfirmGhnWardMappingDto {
  @ApiProperty({ example: 1000001, description: 'GHN province id (_id of the GHN v3 province catalogue)' })
  @IsInt()
  @Min(1)
  @Max(MAX_INT)
  ghnProvinceId: number;

  @ApiProperty({ example: 1003646, description: 'GHN ward id (_id of the GHN v3 ward catalogue), in that province' })
  @IsInt()
  @Min(1)
  @Max(MAX_INT)
  ghnWardId: number;
}

export class GhnWardTargetDto {
  @ApiProperty({ example: 1000001 })
  ghnProvinceId: number;

  @ApiProperty({ example: 'Hồ Chí Minh', description: 'Exactly as in the GHN catalogue' })
  ghnProvinceName: string;

  @ApiProperty({ example: 1003646 })
  ghnWardId: number;

  @ApiProperty({ example: 'Phường Vũng Tàu', description: 'Exactly as in the GHN catalogue' })
  ghnWardName: string;

  @ApiProperty({
    type: String,
    format: 'uuid',
    nullable: true,
    description: 'Admin who confirmed the mapping; null when the sync matched it by name',
  })
  verifiedById: string | null;
}

export class GhnWardMappingDto {
  @ApiProperty({ example: '26740' })
  wardCode: string;

  @ApiProperty({ example: 'Phường Sài Gòn' })
  wardName: string;

  @ApiProperty({ example: '79' })
  provinceCode: string;

  @ApiProperty({ example: 'Thành phố Hồ Chí Minh' })
  provinceName: string;

  @ApiProperty({ example: 3, description: 'Orders with an open shipment_creation_failed flag because the ward had no mapping' })
  flaggedOrderCount: number;

  @ApiProperty({ type: GhnWardTargetDto, nullable: true })
  mapping: GhnWardTargetDto | null;
}

export class PaginatedGhnWardMappingsResponseDto {
  @ApiProperty({ type: [GhnWardMappingDto] })
  data: GhnWardMappingDto[];

  @ApiProperty({ type: PaginationMetaDto })
  meta: PaginationMetaDto;
}
