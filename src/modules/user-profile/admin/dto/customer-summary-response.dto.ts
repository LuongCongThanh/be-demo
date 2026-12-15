import { ApiProperty } from '@nestjs/swagger';
import { AccountStatus } from '#src/modules/user-profile/models/staff-account.model.js';

export class CustomerSummaryResponseDto {
  @ApiProperty()
  id: string;

  @ApiProperty()
  email: string;

  @ApiProperty({ type: String, nullable: true })
  fullName: string | null;

  @ApiProperty({ type: String, nullable: true, description: 'null until the customer enters a phone number' })
  phone: string | null;

  @ApiProperty({ enum: AccountStatus, enumName: 'UserStatus' })
  status: AccountStatus;

  @ApiProperty()
  createdAt: Date;
}
