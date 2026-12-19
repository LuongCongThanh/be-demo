import { ApiProperty } from '@nestjs/swagger';
import { ColorSummaryDto } from '#src/modules/catalog/product-option/api/dto/option-summary.dto.js';
import { FabricPattern, FabricSeason, FabricSource } from '#src/modules/catalog/fabric/models/fabric.model.js';

/** Vải cho Admin và storefront; không có số mét (BR-CAT-24.5). */
export class FabricResponseDto {
  @ApiProperty()
  id: string;

  @ApiProperty({ example: 'VBC-110' })
  code: string;

  @ApiProperty({ example: 'Vitale Barberis Canonico Super 110' })
  name: string;

  @ApiProperty({ example: '100% len merino' })
  composition: string;

  @ApiProperty({ type: Number, nullable: true, example: 110 })
  superGrade: number | null;

  @ApiProperty({ example: 260 })
  weightGramsPerMeter: number;

  @ApiProperty({ enum: FabricPattern, enumName: 'FabricPattern' })
  pattern: FabricPattern;

  @ApiProperty({ enum: FabricSeason, enumName: 'FabricSeason' })
  season: FabricSeason;

  @ApiProperty({ enum: FabricSource, enumName: 'FabricSource' })
  source: FabricSource;

  @ApiProperty({ type: ColorSummaryDto })
  color: ColorSummaryDto;

  @ApiProperty({ type: String, nullable: true })
  imageUrl: string | null;

  @ApiProperty()
  isHidden: boolean;
}
