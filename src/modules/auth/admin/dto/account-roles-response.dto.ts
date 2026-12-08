import { ApiProperty } from '@nestjs/swagger';
import { RoleSummaryResponseDto } from '#src/modules/auth/admin/dto/role-summary-response.dto.js';

export class AccountRolesResponseDto {
  @ApiProperty()
  accountId: string;

  @ApiProperty({ type: [RoleSummaryResponseDto] })
  roles: RoleSummaryResponseDto[];
}
