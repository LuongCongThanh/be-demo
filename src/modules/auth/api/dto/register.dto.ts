import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsBoolean, IsEmail, IsIn, IsNotEmpty, IsString, MaxLength, ValidateIf } from 'class-validator';

/** Đăng ký không nhận mật khẩu hay số điện thoại: mật khẩu đặt qua Link kích hoạt (ADR 0022). */
export class RegisterDto {
  @ApiProperty({ example: 'user@example.com' })
  @IsEmail()
  email!: string;

  @ApiProperty({ example: 'Nguyen Van A' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(255)
  fullName!: string;

  @ApiProperty({ description: 'Must be true: the buyer ticked the data-processing consent checkbox (CMP-01)', example: true })
  @IsBoolean()
  consent!: boolean;

  @ApiProperty({ enum: ['vi', 'en'], description: 'Storefront language at sign-up; used for the interface and emails (BR-AUTH-10)', example: 'vi' })
  @IsIn(['vi', 'en'])
  locale!: 'vi' | 'en';

  @ApiPropertyOptional({
    description: 'Separate, optional marketing email choice (never pre-ticked, CMP-03); omit when the buyer did not answer',
    example: false,
  })
  // `null` không phải lựa chọn: chỉ bỏ qua khi field vắng (Ticket 112 Q3).
  @ValidateIf((_, value) => value !== undefined)
  @IsBoolean()
  marketingConsent?: boolean;
}
