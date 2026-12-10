import { ApiProperty } from '@nestjs/swagger';

export class CustomerProfileResponseDto {
  @ApiProperty()
  id: string;

  @ApiProperty()
  email: string;

  @ApiProperty({ type: String, nullable: true })
  fullName: string | null;

  @ApiProperty({ type: String, nullable: true })
  phone: string | null;

  @ApiProperty({ enum: ['vi', 'en'] })
  interfaceLocale: 'vi' | 'en';

  @ApiProperty({ enum: ['vi', 'en'] })
  emailLocale: 'vi' | 'en';
}
