import { ApiProperty } from '@nestjs/swagger';
import { ArrayMaxSize, IsArray, IsUUID } from 'class-validator';

/** Thay cả danh sách Vải của Sản phẩm (Q7). Vải mới thêm phải đang hiện; Vải ẩn đã có giữ được (BR-CAT-24.3). */
export class SetProductFabricsDto {
  @ApiProperty({
    type: [String],
    format: 'uuid',
    maxItems: 200,
    description: 'The whole list; [] clears it (refused when it leaves an ACTIVE product invalid)',
  })
  @IsArray()
  @ArrayMaxSize(200)
  @IsUUID('all', { each: true })
  fabricIds!: string[];
}

export class ProductFabricsResponseDto {
  @ApiProperty({ type: [String], format: 'uuid' })
  fabricIds: string[];
}
