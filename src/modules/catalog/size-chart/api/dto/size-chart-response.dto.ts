import { ApiProperty, OmitType } from '@nestjs/swagger';
import { BodyMeasurement, CHART_GARMENT_TYPES, CHART_GENDERS } from '#src/modules/catalog/size-chart/models/size-chart.model.js';

const VALUES_SCHEMA = {
  type: 'object',
  additionalProperties: { type: 'number' },
  description: 'Body measurements in cm (steps of 0.5), keyed by column',
  example: { CHEST: 96.5, WAIST: 82 },
} as const;

export class SizeChartRowResponseDto {
  @ApiProperty()
  sizeId: string;

  @ApiProperty({ example: 'M' })
  code: string;

  @ApiProperty({ example: 'Size M' })
  name: string;

  @ApiProperty({ description: 'The size is hidden from the storefront; its row is kept' })
  isHidden: boolean;

  @ApiProperty(VALUES_SCHEMA)
  values: Record<string, number>;
}

export class SizeChartResponseDto {
  @ApiProperty({ enum: CHART_GARMENT_TYPES, example: 'JACKET' })
  garmentType: string;

  @ApiProperty({ enum: CHART_GENDERS, example: 'MEN' })
  gender: string;

  @ApiProperty({ enum: Object.values(BodyMeasurement), isArray: true, example: ['CHEST', 'WAIST', 'SHOULDER_WIDTH', 'SLEEVE_LENGTH'] })
  columns: BodyMeasurement[];

  @ApiProperty({ type: [SizeChartRowResponseDto], description: 'Sizes with a row, in size display order' })
  rows: SizeChartRowResponseDto[];
}

export class StorefrontSizeChartRowResponseDto extends OmitType(SizeChartRowResponseDto, ['isHidden'] as const) {}

export class StorefrontSizeChartResponseDto extends OmitType(SizeChartResponseDto, ['rows'] as const) {
  @ApiProperty({ type: [StorefrontSizeChartRowResponseDto], description: 'Visible sizes with a row, in size display order' })
  rows: StorefrontSizeChartRowResponseDto[];
}
