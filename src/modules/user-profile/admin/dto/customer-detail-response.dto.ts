import { ApiProperty } from '@nestjs/swagger';
import { CustomerSummaryResponseDto } from '#src/modules/user-profile/admin/dto/customer-summary-response.dto.js';

export class DisabledByResponseDto {
  @ApiProperty()
  id: string;

  @ApiProperty()
  email: string;
}

export class LastDisablementResponseDto {
  @ApiProperty({ type: String, nullable: true })
  reason: string | null;

  @ApiProperty()
  disabledAt: Date;

  @ApiProperty({ type: DisabledByResponseDto })
  disabledBy: DisabledByResponseDto;
}

export class CustomerDetailResponseDto extends CustomerSummaryResponseDto {
  @ApiProperty({ description: 'The account has a password hash' })
  hasPassword: boolean;

  @ApiProperty({ description: 'A Google account is linked' })
  googleLinked: boolean;

  @ApiProperty({
    type: LastDisablementResponseDto,
    nullable: true,
    description: 'Latest disablement, kept after the account is enabled again; null when never disabled',
  })
  lastDisablement: LastDisablementResponseDto | null;
}
