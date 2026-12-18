import { ApiProperty } from '@nestjs/swagger';
import { ProductOfferingsResponseDto } from '#src/modules/catalog/product/api/dto/product-offering-response.dto.js';
import { Fit, GarmentType, Gender, ProductStatus } from '#src/modules/catalog/product/models/product.model.js';

export class ProductResponseDto extends ProductOfferingsResponseDto {
  @ApiProperty()
  id: string;

  @ApiProperty()
  categoryId: string;

  @ApiProperty()
  name: string;

  @ApiProperty()
  slug: string;

  @ApiProperty({ nullable: true, type: String })
  description: string | null;

  @ApiProperty({ nullable: true, type: Number, description: 'Shipping weight in grams; null while a DRAFT has none' })
  weightGrams: number | null;

  @ApiProperty({ enum: Gender, enumName: 'Gender' })
  gender: Gender;

  @ApiProperty({ enum: GarmentType, enumName: 'GarmentType', nullable: true, description: 'Garment type; null when not set (BR-CAT-22)' })
  garmentType: GarmentType | null;

  @ApiProperty({ enum: Fit, enumName: 'Fit', nullable: true, description: 'Fit; null when not set (BR-CAT-22)' })
  fit: Fit | null;

  @ApiProperty({ enum: ProductStatus, enumName: 'ProductStatus' })
  status: ProductStatus;

  @ApiProperty({
    nullable: true,
    type: String,
    format: 'date-time',
    description: 'First time the product became ACTIVE',
  })
  publishedAt: Date | null;

  @ApiProperty()
  createdAt: Date;

  @ApiProperty()
  updatedAt: Date;
}
