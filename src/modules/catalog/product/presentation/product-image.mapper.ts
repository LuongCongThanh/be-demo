import type { ImageStorage } from '#src/infrastructure/storage/storage.port.js';
import type { ProductImage } from '#src/modules/catalog/product/domain/product.model.js';
import type { ImageResponseDto } from '#src/modules/catalog/product/presentation/image-response.dto.js';

export function toImageResponse(image: ProductImage, storage: ImageStorage): ImageResponseDto {
  return { ...image, url: storage.publicUrl(image.storageKey) };
}
