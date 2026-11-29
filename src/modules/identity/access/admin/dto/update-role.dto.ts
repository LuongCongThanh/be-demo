import { PartialType } from '@nestjs/swagger';
import { CreateRoleDto } from '#src/modules/identity/access/admin/dto/create-role.dto.js';

/** Every field optional; permissions, when sent, replace the whole set. */
export class UpdateRoleDto extends PartialType(CreateRoleDto) {}
