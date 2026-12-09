import { ApiProperty } from '@nestjs/swagger';
import { IsBoolean, IsEmail, IsIn, IsNotEmpty, IsString, MaxLength } from 'class-validator';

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

  @ApiProperty({ description: 'Version of the privacy policy the form displayed; must match the version the backend accepts', example: '2026-12-01' })
  @IsString()
  @IsNotEmpty()
  policyVersion!: string;

  @ApiProperty({ enum: ['vi', 'en'], description: 'Storefront language at sign-up; used for the interface and emails (BR-AUTH-10)', example: 'vi' })
  @IsIn(['vi', 'en'])
  locale!: 'vi' | 'en';
}
