import { ApiProperty } from '@nestjs/swagger';

/** Kiểu ve hoặc Kiểu cổ; `imageUrl` là ảnh người mẫu mặc kiểu đó (BR-CAT-25.4). */
export class StyleOptionResponseDto {
  @ApiProperty()
  id: string;

  @ApiProperty({ example: 'Ve xuôi (notch)' })
  name: string;

  @ApiProperty({ type: String, nullable: true })
  imageUrl: string | null;

  @ApiProperty()
  isHidden: boolean;
}
