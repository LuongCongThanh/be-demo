import type { ImageStorage } from '#src/infrastructure/storage/storage.port.js';
import type { StyleOptionResponseDto } from '#src/modules/catalog/style-option/api/dto/style-option-response.dto.js';
import type { StyleOption } from '#src/modules/catalog/style-option/models/style-option.model.js';

export function toStyleOptionResponse({ id, name, imageStorageKey, isHidden }: StyleOption, storage: ImageStorage): StyleOptionResponseDto {
  return { id, name, imageUrl: imageStorageKey ? storage.publicUrl(imageStorageKey) : null, isHidden };
}
