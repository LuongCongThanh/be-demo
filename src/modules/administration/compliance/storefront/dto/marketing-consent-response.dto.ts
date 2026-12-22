import { ApiProperty } from '@nestjs/swagger';

/** Lựa chọn email marketing hiện tại của Khách hàng (US-509 AC2). */
export class MarketingConsentResponseDto {
  @ApiProperty({ type: Boolean, nullable: true, description: 'Latest choice; null when the customer has never chosen' })
  granted!: boolean | null;

  @ApiProperty({ type: String, format: 'date-time', nullable: true, description: 'When the latest choice was recorded; null when never chosen' })
  decidedAt!: Date | null;
}
