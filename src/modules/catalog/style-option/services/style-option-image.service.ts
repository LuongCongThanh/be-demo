import { randomUUID } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import { InvalidInputError, UnprocessableError } from '#src/common/errors/business-errors.js';
import { auditChanges } from '#src/common/utils/audit-changes.util.js';
import { TransactionRunner } from '#src/infrastructure/database/transaction-runner.port.js';
import { ImageStorage } from '#src/infrastructure/storage/storage.port.js';
import { IMAGE_FORMATS, IMAGE_MAX_BYTES } from '#src/modules/catalog/product/models/product-image.constants.js';
import { StyleOptionRepository } from '#src/modules/catalog/style-option/services/contracts/style-option.repository.js';
import { StyleOptionService } from '#src/modules/catalog/style-option/services/style-option.service.js';
import type { StyleOption, StyleOptionKind } from '#src/modules/catalog/style-option/models/style-option.model.js';

const imagePrefix = (id: string) => `style-options/${id}/`;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

/** Ảnh người mẫu của Kiểu ve hoặc Kiểu cổ (BR-CAT-25.4, Q11): tuỳ chọn, tải hai bước như ảnh Danh mục. */
@Injectable()
export class StyleOptionImageService {
  constructor(
    private readonly styles: StyleOptionService,
    private readonly repository: StyleOptionRepository,
    private readonly storage: ImageStorage,
    private readonly transactionRunner: TransactionRunner,
  ) {}

  async presign(kind: StyleOptionKind, id: string) {
    await this.styles.findOrFail(kind, id);
    const storageKey = `${imagePrefix(id)}${randomUUID()}`;
    return { ...this.storage.signUpload(storageKey, IMAGE_FORMATS), storageKey };
  }

  async set(kind: StyleOptionKind, id: string, storageKey: string | null, actorUserId: string): Promise<StyleOption> {
    const current = await this.styles.findOrFail(kind, id);
    if (storageKey !== null) {
      const prefix = imagePrefix(id);
      if (!storageKey.startsWith(prefix) || !UUID.test(storageKey.slice(prefix.length))) {
        throw new InvalidInputError('storageKey was not issued for this style');
      }
      const image = await this.storage.findImage(storageKey);
      if (!image || !(IMAGE_FORMATS as readonly string[]).includes(image.format) || image.bytes <= 0 || image.bytes > IMAGE_MAX_BYTES) {
        throw new UnprocessableError('Upload a JPEG, PNG or WebP image of at most 5 MB first');
      }
    }
    // Kho ảnh kiểm ngoài giao dịch; ghi khoá ảnh và dòng audit cùng commit (ticket 89).
    return this.transactionRunner.run(async () => {
      const updated = await this.repository.updateImage(id, storageKey);
      await this.styles.recordAudit(actorUserId, 'style-option.image-update', id, auditChanges(current, updated, ['imageStorageKey']));
      return updated;
    });
  }
}
