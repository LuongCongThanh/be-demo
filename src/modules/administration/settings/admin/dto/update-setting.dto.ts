import { ApiProperty } from '@nestjs/swagger';
import { IsInt, Max, Min } from 'class-validator';

/** Giá trị mới của một Cấu hình vận hành, VND nguyên (AC12). */
export class UpdateSettingDto {
  @ApiProperty({ example: 800_000, minimum: 0, maximum: Number.MAX_SAFE_INTEGER, description: 'Whole VND, 0 or more' })
  @IsInt()
  @Min(0)
  @Max(Number.MAX_SAFE_INTEGER)
  value: number;
}
