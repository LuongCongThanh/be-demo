import { ApiProperty } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsNotEmpty, IsString, MaxLength } from 'class-validator';

/** Lý do bắt buộc với Khách hàng (khác Quản lý shop): lưu vào Lần khoá và audit. */
export class DisableCustomerDto {
  @ApiProperty({ example: 'Bom hàng nhiều lần', maxLength: 500 })
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString()
  @IsNotEmpty()
  @MaxLength(500)
  reason!: string;
}
