import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsBoolean, IsNotEmpty, IsOptional, IsString } from 'class-validator';
import { IsStrongPassword } from '#src/common/validation/is-strong-password.decorator.js';

/**
 * Nhập lại mật khẩu là việc của client (Ticket 96). `consent`/`policyVersion` chỉ cần khi Backend trả
 * `consent_required` cho Link kích hoạt của Tài khoản chưa có Bằng chứng đồng ý (Ticket 103).
 */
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

  @ApiPropertyOptional({
    description: 'Data-processing consent, required only after a `consent_required` response to an activation link',
    example: true,
  })
  @IsOptional()
  @IsBoolean()
  consent?: boolean;

  @ApiPropertyOptional({ description: 'Version of the privacy policy the client displayed with the consent checkbox', example: '2026-12-01' })
  @IsOptional()
  @IsString()
  @IsNotEmpty()
  policyVersion?: string;
}
