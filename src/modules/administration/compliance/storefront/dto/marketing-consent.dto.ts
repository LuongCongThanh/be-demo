import { ApiProperty } from '@nestjs/swagger';
import { IsBoolean } from 'class-validator';

/** Đổi hoặc rút lựa chọn email marketing. Client không gửi phiên bản chính sách: Backend ghi (ADR 0030). */
export class UpdateMarketingConsentDto {
  @ApiProperty({ description: 'true to receive marketing emails, false to refuse or withdraw', example: false })
  @IsBoolean()
  granted!: boolean;
}
