import { ApiProperty } from '@nestjs/swagger';
import { IsNotEmpty, IsString } from 'class-validator';
import { IsStrongPassword } from '#src/common/validation/is-strong-password.decorator.js';

/** `PUT /me/password` (BR-AUTH-03). Nhập lại mật khẩu mới là việc của client, như `set-password`. */
export class ChangePasswordDto {
  @ApiProperty({ example: 'OldAbcde@123456789' })
  @IsString()
  @IsNotEmpty()
  currentPassword: string;

  @ApiProperty({ example: 'NewAbcde@123456789' })
  @IsString()
  @IsStrongPassword()
  newPassword: string;
}
