import { ApiProperty } from '@nestjs/swagger';
import { ArrayMaxSize, IsArray, IsUUID } from 'class-validator';
import { SUIT_COMPONENT_TYPES, type SuitComponentType } from '#src/modules/catalog/product/models/suit.rules.js';

/** Thay cả danh sách món của Bộ vest (Q1): loại suy từ Loại trang phục của từng món (BR-CAT-26.2). */
export class SetSuitComponentsDto {
  @ApiProperty({
    type: [String],
    format: 'uuid',
    maxItems: SUIT_COMPONENT_TYPES.length,
    example: ['0b6d3f1e-8f2a-4c1b-9d7e-2a5c6b7d8e9f', '1c7e4a2f-9a3b-4d2c-8e8f-3b6d7c8e9f0a'],
    description: 'The whole list: at most one JACKET, one TROUSERS and one WAISTCOAT of the suit gender; [] clears it',
  })
  @IsArray()
  @ArrayMaxSize(SUIT_COMPONENT_TYPES.length)
  @IsUUID('all', { each: true })
  productIds!: string[];
}

export class SuitComponentResponseDto {
  @ApiProperty({ enum: SUIT_COMPONENT_TYPES, enumName: 'SuitComponentType' })
  garmentType: SuitComponentType;

  @ApiProperty({ format: 'uuid' })
  productId: string;
}

export class SuitComponentsResponseDto {
  @ApiProperty({ type: [SuitComponentResponseDto], description: 'Ordered JACKET, TROUSERS, WAISTCOAT' })
  components: SuitComponentResponseDto[];
}
