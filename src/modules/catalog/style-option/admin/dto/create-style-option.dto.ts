import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsBoolean, IsNotEmpty, IsOptional, IsString, MaxLength } from 'class-validator';

/** Kiểu ve hoặc Kiểu cổ mới; ảnh người mẫu tải sau qua presign (BR-CAT-25.4). */
export class CreateStyleOptionDto {
  @ApiProperty({ maxLength: 100, example: 'Ve xuôi (notch)' })
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  name!: string;

  @ApiPropertyOptional({ default: false, example: false })
  @IsOptional()
  @IsBoolean()
  isHidden?: boolean;
}
