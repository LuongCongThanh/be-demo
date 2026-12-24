import { ApiProperty } from '@nestjs/swagger';

export class ProvinceResponseDto {
  @ApiProperty({ description: 'Administrative code in force since 07/2025', example: '79' })
  code: string;

  @ApiProperty({ description: 'Full Vietnamese name, unit type included', example: 'Thành phố Hồ Chí Minh' })
  name: string;
}

export class WardResponseDto {
  @ApiProperty({ description: 'Administrative code in force since 07/2025', example: '26740' })
  code: string;

  @ApiProperty({ description: 'Full Vietnamese name, unit type included', example: 'Phường Sài Gòn' })
  name: string;
}
