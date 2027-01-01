import { ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsNotEmpty, IsString, Matches, MaxLength, ValidateIf } from 'class-validator';

const trimmed = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value);
/** Bỏ qua khi không gửi; khác `IsOptional`, `null` vẫn bị từ chối vì các cột này không nhận null. */
const IfSent = () => ValidateIf((_dto, value) => value !== undefined);

/**
 * Thông tin giao hàng Quản lý shop sửa được (BR-ORD-10), cùng giới hạn như lúc đặt đơn. Trường khác, kể cả tỉnh/thành và
 * phường/xã, không có ở đây nên bị từ chối 400.
 */
export class UpdateOrderContactDto {
  @ApiPropertyOptional({ example: 'Nguyen Van A', maxLength: 255 })
  @IfSent()
  @Transform(trimmed)
  @IsString()
  @IsNotEmpty()
  @MaxLength(255)
  contactName?: string;

  @ApiPropertyOptional({ example: '0901234567' })
  @IfSent()
  @Transform(trimmed)
  @IsString()
  @Matches(/^[0-9+(). -]{8,30}$/)
  contactPhone?: string;

  @ApiPropertyOptional({ example: '123 Nguyen Hue, Ben Nghe', maxLength: 500 })
  @IfSent()
  @Transform(trimmed)
  @IsString()
  @IsNotEmpty()
  @MaxLength(500)
  shippingAddress?: string;
}
