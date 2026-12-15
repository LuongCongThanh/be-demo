import { ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsEnum, IsOptional, IsString, MaxLength } from 'class-validator';
import { PaginationDto } from '#src/common/pagination/pagination.dto.js';
import { AccountStatus } from '#src/modules/user-profile/models/staff-account.model.js';

export class ListCustomersQueryDto extends PaginationDto {
  @ApiPropertyOptional({
    maxLength: 100,
    example: 'an@',
    description: 'Digits, +, spaces and - only: phone contains (spaces and - ignored). Anything else: email contains, case-insensitive',
  })
  @IsOptional()
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString()
  @MaxLength(100)
  q?: string;

  @ApiPropertyOptional({ enum: AccountStatus, enumName: 'UserStatus' })
  @IsOptional()
  @IsEnum(AccountStatus)
  status?: AccountStatus;
}
