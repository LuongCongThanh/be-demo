import { ApiProperty } from '@nestjs/swagger';

export class CustomerAddressResponseDto {
  @ApiProperty({ format: 'uuid' })
  id: string;

  @ApiProperty()
  fullName: string;

  @ApiProperty()
  phone: string;

  @ApiProperty()
  provinceCode: string;

  @ApiProperty()
  provinceName: string;

  @ApiProperty()
  wardCode: string;

  @ApiProperty()
  wardName: string;

  @ApiProperty()
  addressLine: string;

  @ApiProperty()
  isDefault: boolean;

  @ApiProperty({ type: String, format: 'date-time' })
  createdAt: Date;

  @ApiProperty({ type: String, format: 'date-time' })
  updatedAt: Date;
}
