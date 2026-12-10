import { ApiProperty } from '@nestjs/swagger';
import { IsEmail, MaxLength } from 'class-validator';

/** Mời Quản lý shop: Admin chỉ nhập email, người được mời tự đặt mật khẩu và tự điền họ tên (US-1001 AC1). */
export class CreateStaffDto {
  @ApiProperty({ example: 'staff@example.com' })
  @IsEmail()
  @MaxLength(255)
  email!: string;
}
