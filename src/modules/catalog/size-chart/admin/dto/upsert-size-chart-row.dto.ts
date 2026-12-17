import { ApiProperty } from '@nestjs/swagger';
import { IsObject } from 'class-validator';

/** Đủ đúng các cột của Loại trang phục; mỗi giá trị cm dương, bội 0,5 (service kiểm theo BR-CAT-23). */
export class UpsertSizeChartRowDto {
  @ApiProperty({
    type: 'object',
    additionalProperties: { type: 'number' },
    description: 'Every column of the garment type, in cm (positive, steps of 0.5)',
    example: { CHEST: 96.5, WAIST: 82, SHOULDER_WIDTH: 45, SLEEVE_LENGTH: 63.5 },
  })
  @IsObject()
  values!: Record<string, unknown>;
}
