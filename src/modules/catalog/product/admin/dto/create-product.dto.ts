import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsEnum, IsInt, IsNotEmpty, IsOptional, IsString, IsUUID, MaxLength, Min } from 'class-validator';
import { Fit, GarmentType, Gender } from '#src/modules/catalog/product/models/product.model.js';
import { OfferingsInputDto } from '#src/modules/catalog/product/admin/dto/offering-input.dto.js';

export class CreateProductDto extends OfferingsInputDto {
  @ApiProperty({ maxLength: 255, example: 'Wireless Headphones' })
  // Trim trước khi validate — tên chỉ gồm khoảng trắng phải bị @IsNotEmpty()
  // từ chối thay vì lọt qua rồi sinh slug rỗng (xem toSlug() trong service).
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsNotEmpty()
  @IsString()
  @MaxLength(255)
  name: string;

  @ApiProperty({
    description: 'UUID của Category đã tồn tại',
    example: '550e8400-e29b-41d4-a716-446655440000',
  })
  @IsNotEmpty()
  @IsUUID()
  categoryId: string;

  @ApiPropertyOptional({
    type: Number,
    minimum: 1,
    description: 'Shipping weight in grams (BR-CAT-06); a DRAFT may leave it empty; null clears it on update',
    example: 250,
    nullable: true,
  })
  @IsOptional()
  @IsInt()
  @Min(1)
  weightGrams?: number | null;

  @ApiProperty({
    enum: Gender,
    enumName: 'Gender',
    example: Gender.UNISEX,
    description: 'Who the product is for (BR-CAT-14)',
  })
  @IsEnum(Gender)
  gender: Gender;

  @ApiPropertyOptional({
    enum: GarmentType,
    enumName: 'GarmentType',
    example: GarmentType.SHIRT,
    nullable: true,
    description: 'Only with gender MEN or WOMEN (BR-CAT-22)',
  })
  @IsOptional()
  @IsEnum(GarmentType)
  garmentType?: GarmentType | null;

  @ApiPropertyOptional({
    enum: Fit,
    enumName: 'Fit',
    example: Fit.SLIM,
    nullable: true,
    description: 'Required to publish any garment type except SUIT (BR-CAT-22)',
  })
  @IsOptional()
  @IsEnum(Fit)
  fit?: Fit | null;

  @ApiPropertyOptional({
    maxLength: 5000,
    description: 'Plain text, Vietnamese only (BR-CAT-10); empty string clears it',
    example: 'Áo thun cotton 100%, form rộng.',
  })
  @IsOptional()
  @IsString()
  @MaxLength(5000)
  description?: string;

  // Không có field `slug` — server tự sinh từ `name`. Không có field `status` —
  // sản phẩm mới luôn là DRAFT (BR-CAT-07), chỉ đổi được qua UpdateProductDto.
}
