import { ApiPropertyOptional, PartialType } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsEnum, IsNotEmpty, IsOptional, IsString, MaxLength, ValidateIf } from 'class-validator';
import { Fit, GarmentType, Gender, ProductStatus } from '#src/modules/catalog/product/models/product.model.js';
import { CreateProductDto } from '#src/modules/catalog/product/admin/dto/create-product.dto.js';

export class UpdateProductDto extends PartialType(CreateProductDto) {
  // Override `name` thay vì để nguyên field @IsOptional() PartialType tự sinh —
  // cùng lý do đã áp dụng ở UpdateCategoryDto: @IsOptional() coi `null` như
  // "absent" nên { "name": null } lọt qua validation rồi Prisma từ chối `null`
  // cho cột NOT NULL bằng PrismaClientValidationError, rơi xuống 500 thay vì
  // 400 vì AllExceptionsFilter chỉ map được PrismaClientKnownRequestError.
  @ApiPropertyOptional({ maxLength: 255, example: 'Wireless Headphones' })
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @ValidateIf((_, value) => value !== undefined)
  @IsNotEmpty()
  @IsString()
  @MaxLength(255)
  declare name?: string;

  // Cùng lý do với `name`: `{ "gender": null }` phải là 400, không phải 500.
  @ApiPropertyOptional({ enum: Gender, enumName: 'Gender', example: Gender.MEN })
  @ValidateIf((_, value) => value !== undefined)
  @IsEnum(Gender)
  declare gender?: Gender;

  // `null` xoá giá trị (@IsOptional coi null như vắng mặt nên lọt tới repository).
  @ApiPropertyOptional({
    enum: GarmentType,
    enumName: 'GarmentType',
    example: GarmentType.SHIRT,
    nullable: true,
    description: 'null clears it (BR-CAT-22)',
  })
  @IsOptional()
  @IsEnum(GarmentType)
  declare garmentType?: GarmentType | null;

  @ApiPropertyOptional({ enum: Fit, enumName: 'Fit', example: Fit.SLIM, nullable: true, description: 'null clears it (BR-CAT-22)' })
  @IsOptional()
  @IsEnum(Fit)
  declare fit?: Fit | null;

  @ApiPropertyOptional({
    enum: ProductStatus,
    enumName: 'ProductStatus',
    example: ProductStatus.ACTIVE,
    description: 'DRAFT → ACTIVE, ACTIVE ↔ ARCHIVED, DRAFT → ARCHIVED; never back to DRAFT',
  })
  @IsOptional()
  @IsEnum(ProductStatus)
  status?: ProductStatus;
}
