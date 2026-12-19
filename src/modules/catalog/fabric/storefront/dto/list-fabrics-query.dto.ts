import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsEnum, IsOptional, IsString, Matches, MaxLength } from 'class-validator';
import { FabricPattern, FabricSeason } from '#src/modules/catalog/fabric/models/fabric.model.js';

/** BR-CAT-24.2, Q12: một giá trị mỗi tham số, kết hợp AND. */
export class ListFabricsQueryDto {
  @ApiPropertyOptional({ enum: FabricSeason, enumName: 'FabricSeason' })
  @IsOptional()
  @IsEnum(FabricSeason)
  season?: FabricSeason;

  @ApiPropertyOptional({ enum: FabricPattern, enumName: 'FabricPattern' })
  @IsOptional()
  @IsEnum(FabricPattern)
  pattern?: FabricPattern;

  @ApiPropertyOptional({ description: 'Color code of the shared palette (BR-CAT-11)', example: 'NAVY' })
  @IsOptional()
  @IsString()
  @MaxLength(30)
  @Matches(/^[A-Z0-9-]+$/, { message: 'color must be a palette color code' })
  color?: string;
}
