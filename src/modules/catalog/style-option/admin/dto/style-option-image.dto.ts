import { ApiProperty } from '@nestjs/swagger';
import { IsIn, IsInt, IsString, Max, Min, ValidateIf } from 'class-validator';
import { IMAGE_CONTENT_TYPES, IMAGE_MAX_BYTES } from '#src/modules/catalog/product/models/product-image.constants.js';

export class PresignStyleOptionImageDto {
  @ApiProperty({ enum: IMAGE_CONTENT_TYPES, example: 'image/webp' })
  @IsIn(IMAGE_CONTENT_TYPES)
  contentType: (typeof IMAGE_CONTENT_TYPES)[number];

  @ApiProperty({ minimum: 1, maximum: IMAGE_MAX_BYTES, example: 524288 })
  @IsInt()
  @Min(1)
  @Max(IMAGE_MAX_BYTES)
  size: number;
}

export class SetStyleOptionImageDto {
  @ApiProperty({
    nullable: true,
    type: String,
    example: 'style-options/550e8400-e29b-41d4-a716-446655440000/550e8400-e29b-41d4-a716-446655440001',
    description: 'Uploaded key from presign, or null to remove the image',
  })
  @ValidateIf((_, value) => value !== null)
  @IsString()
  storageKey: string | null;
}
