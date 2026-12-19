import { OmitType, PartialType } from '@nestjs/swagger';
import { CreateFabricDto } from '#src/modules/catalog/fabric/admin/dto/create-fabric.dto.js';

/** `code` không đổi được: storefront tham chiếu theo mã. */
export class UpdateFabricDto extends PartialType(OmitType(CreateFabricDto, ['code'] as const)) {}
