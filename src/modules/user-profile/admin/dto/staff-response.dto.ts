import { ApiProperty } from '@nestjs/swagger';
import { AccountStatus } from '#src/modules/user-profile/domain/staff-account.model.js';

export class StaffResponseDto {
  @ApiProperty()
  id: string;

  @ApiProperty()
  email: string;

  @ApiProperty()
  name: string;

  @ApiProperty({ enum: AccountStatus, enumName: 'UserStatus' })
  status: AccountStatus;

  @ApiProperty({ enum: ['STAFF'], example: 'STAFF', description: 'Fixed role of the account; always STAFF here' })
  role: 'STAFF';

  @ApiProperty()
  createdAt: Date;

  @ApiProperty()
  updatedAt: Date;
}
