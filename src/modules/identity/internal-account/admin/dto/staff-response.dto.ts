import { ApiProperty } from '@nestjs/swagger';
import { AccountStatus } from '#src/modules/identity/internal-account/domain/staff-account.model.js';
import { RoleSummaryResponseDto } from '#src/modules/identity/access/presentation/role-summary-response.dto.js';

export class StaffResponseDto {
  @ApiProperty()
  id: string;

  @ApiProperty()
  email: string;

  @ApiProperty()
  name: string;

  @ApiProperty({ enum: AccountStatus, enumName: 'UserStatus' })
  status: AccountStatus;

  @ApiProperty({ type: [RoleSummaryResponseDto], description: 'RBAC roles assigned to the account, sorted by name' })
  roles: RoleSummaryResponseDto[];

  @ApiProperty()
  createdAt: Date;

  @ApiProperty()
  updatedAt: Date;
}
