import { ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsEmail, IsNotEmpty, IsOptional, IsString, MaxLength } from 'class-validator';

/** Trường vắng mặt thì giữ nguyên. Đổi email: mật khẩu bị xoá, mọi phiên mất hiệu lực, Lời mời mới gửi tới email mới. */
export class UpdateStaffDto {
  @ApiPropertyOptional({ example: 'Nguyen Van C' })
  @IsOptional()
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString()
  @IsNotEmpty()
  @MaxLength(255)
  fullName?: string;

  @ApiPropertyOptional({ example: 'new-staff@example.com' })
  @IsOptional()
  @IsEmail()
  @MaxLength(255)
  email?: string;
}
