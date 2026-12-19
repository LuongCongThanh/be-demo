import { PartialType } from '@nestjs/swagger';
import { CreateStyleOptionDto } from '#src/modules/catalog/style-option/admin/dto/create-style-option.dto.js';

export class UpdateStyleOptionDto extends PartialType(CreateStyleOptionDto) {}
