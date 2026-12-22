import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsBoolean, IsIn, IsNotEmpty, IsOptional, IsString, ValidateIf } from 'class-validator';

/**
 * `consent` chỉ cần sau phản hồi `consent_required`: tạo Tài khoản mới, hoặc kích hoạt Tài khoản
 * Chờ kích hoạt chưa có Bằng chứng đồng ý (US-502, ADR 0026).
 */
export class GoogleLoginDto {
  @ApiProperty({ description: 'Google ID token from GIS/Google OAuth', example: 'eyJhbGciOiJSUzI1NiIsImtpZCI6IjEifQ.payload.signature' })
  @IsString()
  @IsNotEmpty()
  idToken: string;

  @ApiPropertyOptional({
    description:
      'Data-processing consent, required only after a `consent_required` response (new account, or an awaiting-activation account without consent evidence)',
    example: true,
  })
  @IsOptional()
  @IsBoolean()
  consent?: boolean;

  @ApiPropertyOptional({
    enum: ['vi', 'en'],
    description: 'Storefront language, used only when a new account is created (default vi)',
    example: 'vi',
  })
  @IsOptional()
  @IsIn(['vi', 'en'])
  locale?: 'vi' | 'en';

  @ApiPropertyOptional({
    description:
      'Separate, optional marketing email choice (CMP-03), stored only when the account has no choice yet; an earlier choice is never overwritten',
    example: false,
  })
  // `null` không phải lựa chọn: chỉ bỏ qua khi field vắng (Ticket 112 Q2, Q3).
  @ValidateIf((_, value) => value !== undefined)
  @IsBoolean()
  marketingConsent?: boolean;
}
