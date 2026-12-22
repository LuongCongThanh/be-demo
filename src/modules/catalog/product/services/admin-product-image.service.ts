import { randomUUID } from 'node:crypto';
import { Injectable, Logger } from '@nestjs/common';
import { InvalidInputError, NotFoundError, UnprocessableError } from '#src/common/errors/business-errors.js';
import { auditChanges, auditSnapshot } from '#src/common/utils/audit-changes.util.js';
import { AuditLog, type AuditEntry } from '#src/infrastructure/audit/audit-log.port.js';
import { TransactionRunner } from '#src/infrastructure/database/transaction-runner.port.js';
import { ImageStorage, type SignedUpload } from '#src/infrastructure/storage/storage.port.js';
import { ProductOptionService } from '#src/modules/catalog/product-option/services/product-option.service.js';
import {
  ProductImageRepository,
  type NewProductImage,
  type ProductImageChanges,
} from '#src/modules/catalog/product/services/contracts/product-image.repository.js';
import { IMAGE_FORMATS, IMAGE_MAX_BYTES, imageKeyPrefix, isImageKeyOf } from '#src/modules/catalog/product/models/product-image.constants.js';
import { ProductRepository } from '#src/modules/catalog/product/services/contracts/product.repository.js';
import { assertEnoughImagesToPublish } from '#src/modules/catalog/product/models/product-offering.rules.js';
import type { ProductImage } from '#src/modules/catalog/product/models/product.model.js';
import { PRODUCT_IMAGE_AUDIT_ENTITY, PRODUCT_IMAGE_AUDIT_FIELDS } from '#src/modules/catalog/product/models/product-audit.js';

export type CreateImageInput = Omit<NewProductImage, 'productId'>;

/**
 * Ảnh theo màu (BR-CAT-05). Upload hai bước: `presign` ký tham số để CMS up
 * thẳng lên kho ảnh, rồi `create` kiểm file thật trong kho (loại, dung lượng)
 * trước khi ghi metadata. API không nhận byte ảnh.
 * Ảnh không màu (`colorId` null) là ảnh chung của Sản phẩm.
 * Tối đa một ảnh primary cho mỗi
 * (product, color) và một cho nhóm ảnh chung: đặt primary mới sẽ bỏ cờ ảnh primary cũ trong cùng
 * transaction; partial unique index ở DB là chốt chặn khi chạy đồng thời (adapter trả 409).
 */
@Injectable()
export class AdminProductImageService {
  private readonly logger = new Logger(AdminProductImageService.name);

  constructor(
    private readonly images: ProductImageRepository,
    private readonly products: ProductRepository,
    private readonly options: ProductOptionService,
    private readonly storage: ImageStorage,
    private readonly transactionRunner: TransactionRunner,
    private readonly audit: AuditLog,
  ) {}

  /** `contentType`/`size` chỉ là lời khai của client; `create` kiểm lại trên file thật. */
  async presign(productId: string, _dto: unknown): Promise<SignedUpload & { storageKey: string }> {
    await this.assertProduct(productId);
    const storageKey = `${imageKeyPrefix(productId)}${randomUUID()}`;
    return { ...this.storage.signUpload(storageKey, IMAGE_FORMATS), storageKey };
  }

  async create(productId: string, dto: CreateImageInput, actorUserId: string): Promise<ProductImage> {
    const colorId = dto.colorId ?? null;
    const [, color] = await Promise.all([this.assertProduct(productId), colorId ? this.options.findColor(colorId) : null]);
    if (colorId && !color) throw new InvalidInputError(`Color #${colorId} does not exist`);
    if (!isImageKeyOf(productId, dto.storageKey)) {
      throw new InvalidInputError('storageKey was not issued for this product');
    }
    await this.assertUploaded(dto.storageKey);

    return this.transactionRunner.run(async () => {
      if (dto.isPrimary) await this.images.demotePrimary(productId, colorId);
      const created = await this.images.create({ ...dto, colorId, productId });
      await this.recordAudit(actorUserId, 'product-image.create', created.id, { after: auditSnapshot(created, PRODUCT_IMAGE_AUDIT_FIELDS) });
      return created;
    });
  }

  async update(productId: string, imageId: string, dto: ProductImageChanges, actorUserId: string): Promise<ProductImage> {
    const image = await this.findOrThrow(productId, imageId);
    return this.transactionRunner.run(async () => {
      if (dto.isPrimary && !image.isPrimary) await this.images.demotePrimary(productId, image.colorId);
      const updated = await this.images.update(imageId, dto);
      await this.recordAudit(actorUserId, 'product-image.update', imageId, auditChanges(image, updated, PRODUCT_IMAGE_AUDIT_FIELDS));
      return updated;
    });
  }

  /** Xoá bản ghi trước; xoá file trong kho là best-effort (lỗi chỉ log, file mồ côi dọn sau). */
  async remove(productId: string, imageId: string, actorUserId: string): Promise<void> {
    const image = await this.findOrThrow(productId, imageId);
    const count = await this.transactionRunner.run(async () => {
      // BR-CAT-20.5, Q12: xoá ảnh làm Sản phẩm `active` còn dưới 3 ảnh bị từ chối; đếm dưới khoá dòng Sản phẩm.
      if ((await this.products.findById(productId, { lockForUpdate: true }))?.status === 'ACTIVE') {
        assertEnoughImagesToPublish(await this.products.countImages(productId, imageId));
      }
      const deleted = await this.images.delete(productId, imageId);
      if (deleted > 0) {
        await this.recordAudit(actorUserId, 'product-image.delete', imageId, { before: auditSnapshot(image, PRODUCT_IMAGE_AUDIT_FIELDS) });
      }
      return deleted;
    });
    if (count === 0) throw new NotFoundError(`Image #${imageId} not found on product #${productId}`);
    await this.storage.destroy(image.storageKey).catch((err: unknown) => {
      this.logger.warn(`Image ${image.storageKey} removed from product but not from storage: ${String(err)}`);
    });
  }

  /** Một dòng `audit_logs` cho ảnh Sản phẩm, trong giao dịch đang mở (ADR 0005, ticket 89). */
  private recordAudit(actorUserId: string, action: string, entityId: string, changes: Pick<AuditEntry, 'before' | 'after'>): Promise<void> {
    return this.audit.record({ actorUserId, action, entityType: PRODUCT_IMAGE_AUDIT_ENTITY, entityId, ...changes });
  }

  /** File phải có trong kho, đúng định dạng và không quá 5MB; sai thì xoá file và trả 422. */
  private async assertUploaded(storageKey: string): Promise<void> {
    const stored = await this.storage.findImage(storageKey);
    if (!stored) throw new UnprocessableError('Image was not uploaded to storage');
    const formatOk = (IMAGE_FORMATS as readonly string[]).includes(stored.format);
    if (formatOk && stored.bytes <= IMAGE_MAX_BYTES) return;
    await this.storage.destroy(storageKey).catch(() => undefined);
    throw new UnprocessableError(formatOk ? `Image is larger than ${IMAGE_MAX_BYTES} bytes` : `Image format ${stored.format} is not allowed`);
  }

  private async assertProduct(productId: string): Promise<void> {
    if (!(await this.images.productExists(productId))) throw new NotFoundError(`Product #${productId} not found`);
  }

  private async findOrThrow(productId: string, imageId: string): Promise<ProductImage> {
    const image = await this.images.findOne(productId, imageId);
    if (!image) throw new NotFoundError(`Image #${imageId} not found on product #${productId}`);
    return image;
  }
}
