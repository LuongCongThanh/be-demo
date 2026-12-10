import { ApiProperty } from '@nestjs/swagger';
import { Permission } from '#src/security/contracts/permission.enum.js';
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

/** `GET /auth/me`: thêm Quyền (tính từ loại Tài khoản `role`); login giữ `AuthUserResponseDto`. */
export class MeResponseDto extends AuthUserResponseDto {
  @ApiProperty({
    enum: Permission,
    enumName: 'Permission',
    isArray: true,
    example: [Permission.CATALOG_PRODUCT_VIEW],
    description: 'Permissions of the fixed role given by the account type: every permission for ADMIN, the staff set for STAFF, none for CUSTOMER',
  })
  permissions: Permission[];
}
