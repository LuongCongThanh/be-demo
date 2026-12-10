import { ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsNotEmpty, IsOptional, IsString, MaxLength } from 'class-validator';

/** Lý do không bắt buộc với Quản lý shop; nếu gửi thì lưu vào Lần khoá và audit. */
export class DisableStaffDto {
  @ApiPropertyOptional({ example: 'Đã nghỉ việc' })
  @IsOptional()
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString()
  @IsNotEmpty()
  @MaxLength(500)
  reason?: string;
}
