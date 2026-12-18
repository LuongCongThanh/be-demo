import { ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsBoolean, IsInt, IsOptional, Max, Min, ValidateIf, ValidateNested } from 'class-validator';
import type { OfferingsInput } from '#src/modules/catalog/product/models/product-offering-input.rules.js';

/** Hàng có sẵn: bật/tắt (ADR 0019). Vắng = không đổi (khi tạo: bật). */
export class ReadyToWearInputDto {
  @ApiPropertyOptional({ description: 'Sell ready-to-wear (variants with stock); defaults to true on create' })
  // Cột NOT NULL: `{ "enabled": null }` phải là 400, không phải 500 (@IsOptional cho null lọt qua).
  @ValidateIf((_, value) => value !== undefined)
  @IsBoolean()
  enabled?: boolean;
}

/** May đo: bật/tắt và Giá từ (ADR 0019). */
export class BespokeInputDto {
  @ApiPropertyOptional({ description: 'Sell bespoke; defaults to false on create' })
  // Cột NOT NULL: `{ "enabled": null }` phải là 400, không phải 500 (@IsOptional cho null lọt qua).
  @ValidateIf((_, value) => value !== undefined)
  @IsBoolean()
  enabled?: boolean;

  @ApiPropertyOptional({
    type: Number,
    minimum: 1,
    nullable: true,
    description: 'Starting price in integer VND; null clears it (a DRAFT may leave it empty)',
    example: 3500000,
  })
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(Number.MAX_SAFE_INTEGER)
  priceFrom?: number | null;
}

/** Hai khối Phương thức bán trong body tạo/sửa Sản phẩm. */
export class OfferingsInputDto implements OfferingsInput {
  @ApiPropertyOptional({ type: ReadyToWearInputDto })
  @IsOptional()
  @ValidateNested()
  @Type(() => ReadyToWearInputDto)
  readyToWear?: ReadyToWearInputDto;

  @ApiPropertyOptional({ type: BespokeInputDto })
  @IsOptional()
  @ValidateNested()
  @Type(() => BespokeInputDto)
  bespoke?: BespokeInputDto;
}
