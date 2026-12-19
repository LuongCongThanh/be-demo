import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsBoolean, IsEnum, IsInt, IsNotEmpty, IsOptional, IsString, IsUUID, Matches, Max, MaxLength, Min, ValidateIf } from 'class-validator';
import { FabricPattern, FabricSeason, FabricSource } from '#src/modules/catalog/fabric/models/fabric.model.js';
import { MAX_SUPER_GRADE, MIN_SUPER_GRADE } from '#src/modules/catalog/fabric/models/fabric.rules.js';

const trim = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value);

/** Vải mới (BR-CAT-24.1). Không có số mét hay định mức (BR-CAT-24.5). */
export class CreateFabricDto {
  /** Khớp CHECK `^[A-Z0-9-]+$` trong DB, như mã size và màu. */
  @ApiProperty({ maxLength: 30, pattern: '^[A-Z0-9-]+$', example: 'VBC-110' })
  @IsString()
  @MaxLength(30)
  @Matches(/^[A-Z0-9-]+$/, { message: 'code must contain only uppercase letters, digits and hyphens' })
  code!: string;

  @ApiProperty({ maxLength: 100, example: 'Vitale Barberis Canonico Super 110' })
  @Transform(trim)
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  name!: string;

  @ApiProperty({ maxLength: 200, example: '100% len merino' })
  @Transform(trim)
  @IsString()
  @IsNotEmpty()
  @MaxLength(200)
  composition!: string;

  @ApiPropertyOptional({ minimum: MIN_SUPER_GRADE, maximum: MAX_SUPER_GRADE, nullable: true, example: 110, description: 'Wool only' })
  @IsOptional()
  @ValidateIf((_, value) => value !== null)
  @IsInt()
  @Min(MIN_SUPER_GRADE)
  @Max(MAX_SUPER_GRADE)
  superGrade?: number | null;

  @ApiProperty({ minimum: 1, example: 260, description: 'Grams per metre' })
  @IsInt()
  @Min(1)
  weightGramsPerMeter!: number;

  @ApiProperty({ enum: FabricPattern, enumName: 'FabricPattern', example: FabricPattern.SOLID })
  @IsEnum(FabricPattern)
  pattern!: FabricPattern;

  @ApiProperty({ enum: FabricSeason, enumName: 'FabricSeason', example: FabricSeason.ALL_SEASON })
  @IsEnum(FabricSeason)
  season!: FabricSeason;

  @ApiProperty({ enum: FabricSource, enumName: 'FabricSource', example: FabricSource.IN_STORE, description: 'IN_STORE or SUPPLIER_ORDER' })
  @IsEnum(FabricSource)
  source!: FabricSource;

  @ApiProperty({ format: 'uuid', example: '3fa85f64-5717-4562-b3fc-2c963f66afa6', description: 'A visible color of the shared palette' })
  @IsUUID()
  colorId!: string;

  @ApiPropertyOptional({ default: false, example: false })
  @IsOptional()
  @IsBoolean()
  isHidden?: boolean;
}
