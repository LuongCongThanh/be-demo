import { ApiProperty } from '@nestjs/swagger';

/**
 * Vai trò gắn trong response Staff. Cùng tên và cùng hình với `RoleSummaryResponseDto` của `auth`
 * (module khác không được import DTO của `auth`), để OpenAPI vẫn chỉ có một schema `RoleSummaryResponseDto`.
 * Đổi một bên thì đổi cả bên kia.
 */
export class RoleSummaryResponseDto {
  @ApiProperty()
  id: string;

  @ApiProperty()
  name: string;

  @ApiProperty()
  isSystem: boolean;
}
