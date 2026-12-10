import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsBoolean, IsIn, IsNotEmpty, IsOptional, IsString } from 'class-validator';

/**
 * `consent`/`policyVersion` chỉ cần sau phản hồi `consent_required`: tạo Tài khoản mới, hoặc kích hoạt Tài khoản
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

  @ApiPropertyOptional({ description: 'Version of the privacy policy the client displayed with the consent checkbox', example: '2026-12-01' })
  @IsOptional()
  @IsString()
  @IsNotEmpty()
  policyVersion?: string;

  @ApiPropertyOptional({
    enum: ['vi', 'en'],
    description: 'Storefront language, used only when a new account is created (default vi)',
    example: 'vi',
  })
  @IsOptional()
  @IsIn(['vi', 'en'])
  locale?: 'vi' | 'en';
}
