import { ApiProperty } from '@nestjs/swagger';
import { INVITATION_STATUSES, type InvitationStatus } from '#src/modules/auth/services/auth.service.js';
import { AccountStatus } from '#src/modules/user-profile/domain/staff-account.model.js';

export class StaffResponseDto {
  @ApiProperty()
  id: string;

  @ApiProperty()
  email: string;

  @ApiProperty({ type: String, nullable: true, description: 'null until the invited staff member fills it in; show the email instead' })
  fullName: string | null;

  @ApiProperty({ enum: AccountStatus, enumName: 'UserStatus' })
  status: AccountStatus;

  @ApiProperty({ enum: ['STAFF'], example: 'STAFF', description: 'Fixed role of the account; always STAFF here' })
  role: 'STAFF';

  @ApiProperty({
    enum: INVITATION_STATUSES,
    enumName: 'StaffInvitationStatus',
    nullable: true,
    description: 'Status of the latest invitation; null when the account was never invited',
  })
  invitationStatus: InvitationStatus | null;

  @ApiProperty({ type: Date, nullable: true, description: 'Expiry of the latest invitation; null when never invited' })
  invitationExpiresAt: Date | null;

  @ApiProperty()
  createdAt: Date;

  @ApiProperty()
  updatedAt: Date;
}
