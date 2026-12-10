import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsIn, IsOptional, IsString, Matches, MaxLength } from 'class-validator';

/** `PATCH /me`: mọi loại sửa họ tên; số điện thoại và ngôn ngữ chỉ Khách hàng (Tài khoản nội bộ gửi: `400`). */
export class UpdateMeDto {
  @ApiPropertyOptional({ example: 'Nguyen Van A' })
  @IsOptional()
  @IsString()
  @MaxLength(255)
  fullName?: string;

  @ApiPropertyOptional({ example: '0912345678', description: 'Customer accounts only' })
  @IsOptional()
  @IsString()
  @Matches(/^[0-9+\-\s]{8,15}$/)
  phone?: string;

  @ApiPropertyOptional({ enum: ['vi', 'en'], example: 'vi', description: 'Customer accounts only' })
  @IsOptional()
  @IsIn(['vi', 'en'])
  interfaceLocale?: 'vi' | 'en';

  @ApiPropertyOptional({ enum: ['vi', 'en'], example: 'en', description: 'Customer accounts only' })
  @IsOptional()
  @IsIn(['vi', 'en'])
  emailLocale?: 'vi' | 'en';
}
