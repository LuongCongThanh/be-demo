import { randomUUID } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import { InvalidInputError, UnprocessableError } from '#src/common/errors/business-errors.js';
import { ImageStorage } from '#src/infrastructure/storage/storage.port.js';
import { FabricRepository } from '#src/modules/catalog/fabric/services/contracts/fabric.repository.js';
import { FabricService } from '#src/modules/catalog/fabric/services/fabric.service.js';
import type { Fabric } from '#src/modules/catalog/fabric/models/fabric.model.js';
import { IMAGE_FORMATS, IMAGE_MAX_BYTES } from '#src/modules/catalog/product/models/product-image.constants.js';

const fabricImagePrefix = (id: string) => `fabrics/${id}/`;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

/** Ảnh của Vải (BR-CAT-24.1, Q11): tuỳ chọn, tải hai bước như ảnh Danh mục; không tính vào ảnh Sản phẩm (BR-CAT-29.2). */
@Injectable()
export class FabricImageService {
  constructor(
    private readonly fabrics: FabricService,
    private readonly repository: FabricRepository,
    private readonly storage: ImageStorage,
  ) {}

  async presign(id: string) {
    await this.fabrics.findOrFail(id);
    const storageKey = `${fabricImagePrefix(id)}${randomUUID()}`;
    return { ...this.storage.signUpload(storageKey, IMAGE_FORMATS), storageKey };
  }

  async set(id: string, storageKey: string | null): Promise<Fabric> {
    await this.fabrics.findOrFail(id);
    if (storageKey !== null) {
      const prefix = fabricImagePrefix(id);
      if (!storageKey.startsWith(prefix) || !UUID.test(storageKey.slice(prefix.length))) {
        throw new InvalidInputError('storageKey was not issued for this fabric');
      }
      const image = await this.storage.findImage(storageKey);
      if (!image || !(IMAGE_FORMATS as readonly string[]).includes(image.format) || image.bytes <= 0 || image.bytes > IMAGE_MAX_BYTES) {
        throw new UnprocessableError('Upload a JPEG, PNG or WebP image of at most 5 MB first');
      }
    }
    // Không xoá object cũ ở đây: một request đồng thời có thể gắn lại nó (như ảnh Danh mục).
    return this.repository.updateImage(id, storageKey);
  }
}
