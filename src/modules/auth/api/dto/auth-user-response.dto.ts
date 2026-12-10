import { ApiProperty } from '@nestjs/swagger';
import { AccountType } from '#src/modules/auth/models/account.model.js';

export class AuthUserResponseDto {
  @ApiProperty()
  id: string;

  @ApiProperty()
  email: string;

  @ApiProperty({ type: String, nullable: true, description: 'null khi Quản lý shop được mời chưa điền họ tên' })
  fullName: string | null;

  @ApiProperty({ enum: AccountType, enumName: 'AccountType', example: AccountType.CUSTOMER })
  role: AccountType;

  @ApiProperty()
  emailVerified: boolean;
}
