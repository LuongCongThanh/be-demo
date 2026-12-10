import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsIn, IsNotEmpty, IsOptional, IsString, Matches, MaxLength, ValidateIf } from 'class-validator';

/**
 * `PATCH /me`: mọi loại sửa họ tên; số điện thoại và ngôn ngữ chỉ Khách hàng (Tài khoản nội bộ gửi: `400`).
 * Họ tên và ngôn ngữ bỏ trống thì giữ nguyên, nhưng gửi `null` hay chuỗi rỗng thì `400`: không xoá được họ tên bắt buộc
 * của Khách hàng (Ticket 103) và không để `null` rơi xuống cột NOT NULL thành `500`.
 */
export class UpdateMeDto {
  @ApiPropertyOptional({ example: 'Nguyen Van A' })
  @ValidateIf((_, value) => value !== undefined)
  @IsString()
  @IsNotEmpty()
  @MaxLength(255)
  fullName?: string;

  @ApiPropertyOptional({ example: '0912345678', description: 'Customer accounts only' })
  @IsOptional()
  @IsString()
  @Matches(/^[0-9+\-\s]{8,15}$/)
  phone?: string;

  @ApiPropertyOptional({ enum: ['vi', 'en'], example: 'vi', description: 'Customer accounts only' })
  @ValidateIf((_, value) => value !== undefined)
  @IsIn(['vi', 'en'])
  interfaceLocale?: 'vi' | 'en';

  @ApiPropertyOptional({ enum: ['vi', 'en'], example: 'en', description: 'Customer accounts only' })
  @ValidateIf((_, value) => value !== undefined)
  @IsIn(['vi', 'en'])
  emailLocale?: 'vi' | 'en';
}
