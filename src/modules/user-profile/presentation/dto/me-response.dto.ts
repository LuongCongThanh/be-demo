import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Permission } from '#src/security/contracts/permission.enum.js';

const ACCOUNT_TYPES = ['CUSTOMER', 'STAFF', 'ADMIN'] as const;

/**
 * `GET`/`PATCH /me`. Khách hàng có `phone`, ngôn ngữ, `hasPassword`, `googleLinked`; Tài khoản nội bộ có `role` và
 * `permissions`. Đây là nơi duy nhất client đọc Quyền.
 */
export class MeResponseDto {
  @ApiProperty()
  id: string;

  @ApiProperty()
  email: string;

  @ApiProperty({ type: String, nullable: true, description: 'Null for an invited staff account that has not filled it in yet' })
  fullName: string | null;

  @ApiProperty({ enum: ACCOUNT_TYPES })
  accountType: (typeof ACCOUNT_TYPES)[number];

  @ApiPropertyOptional({ type: String, nullable: true, description: 'Customer accounts only' })
  phone?: string | null;

  @ApiPropertyOptional({ enum: ['vi', 'en'], description: 'Customer accounts only' })
  interfaceLocale?: 'vi' | 'en';

  @ApiPropertyOptional({ enum: ['vi', 'en'], description: 'Customer accounts only' })
  emailLocale?: 'vi' | 'en';

  @ApiPropertyOptional({ description: 'Customer accounts only. True when the account has a password (forgot password sets one)' })
  hasPassword?: boolean;

  @ApiPropertyOptional({ description: 'Customer accounts only. True when a Google account is linked' })
  googleLinked?: boolean;

  @ApiPropertyOptional({ enum: ['STAFF', 'ADMIN'], description: 'Internal accounts only: the fixed role' })
  role?: 'STAFF' | 'ADMIN';

  @ApiPropertyOptional({
    enum: Permission,
    enumName: 'Permission',
    isArray: true,
    example: [Permission.CATALOG_PRODUCT_VIEW],
    description: 'Internal accounts only: every permission for ADMIN, the staff set for STAFF',
  })
  permissions?: Permission[];
}
