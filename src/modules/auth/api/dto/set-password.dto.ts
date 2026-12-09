import { ApiProperty } from '@nestjs/swagger';
import { IsNotEmpty, IsString } from 'class-validator';
import { IsStrongPassword } from '#src/common/validation/is-strong-password.decorator.js';

/** Nhập lại mật khẩu là việc của client (Ticket 96). Ticket 103 thêm `consent`/`policyVersion` khi kích hoạt. */
export class SetPasswordDto {
  @ApiProperty({
    description: 'Raw token taken from the set-password link sent by email',
    example: '9f86d081884c7d659a2feaa0c55ad015a3bf4f1b2b0b822cd15d6c15b0f00a08',
  })
  @IsString()
  @IsNotEmpty()
  token: string;

  @ApiProperty({ example: 'NewAbcde@123456789' })
  @IsString()
  @IsStrongPassword()
  password: string;
}
