import type { ImageStorage } from '#src/infrastructure/storage/storage.port.js';
import type { FabricResponseDto } from '#src/modules/catalog/fabric/api/dto/fabric-response.dto.js';
import type { Fabric } from '#src/modules/catalog/fabric/models/fabric.model.js';

export function toFabricResponse({ imageStorageKey, ...fabric }: Fabric, storage: ImageStorage): FabricResponseDto {
  return { ...fabric, imageUrl: imageStorageKey ? storage.publicUrl(imageStorageKey) : null };
}
