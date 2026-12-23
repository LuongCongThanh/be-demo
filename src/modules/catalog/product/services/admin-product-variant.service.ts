import { Injectable } from '@nestjs/common';
import { Clock } from '#src/infrastructure/clock/clock.port.js';
import { ConflictError, InvalidInputError, NotFoundError } from '#src/common/errors/business-errors.js';
import { auditChanges, auditSnapshot } from '#src/common/utils/audit-changes.util.js';
import { AuditLog, type AuditEntry } from '#src/infrastructure/audit/audit-log.port.js';
import { TransactionRunner } from '#src/infrastructure/database/transaction-runner.port.js';
import { InventoryService } from '#src/modules/inventory/services/inventory.service.js';
import { PricingService } from '#src/modules/catalog/pricing/services/pricing.service.js';
import { ProductOptionService } from '#src/modules/catalog/product-option/services/product-option.service.js';
import { ProductRepository, type NewVariant } from '#src/modules/catalog/product/services/contracts/product.repository.js';
import { AdminSuitService } from '#src/modules/catalog/product/services/admin-suit.service.js';
import { ProductPublishStateService } from '#src/modules/catalog/product/services/product-publish-state.service.js';
import type { ProductVariant, VariantStatus, VariantWithOptions } from '#src/modules/catalog/product/models/product.model.js';
import { VARIANT_AUDIT_ENTITY, VARIANT_AUDIT_FIELDS } from '#src/modules/catalog/product/models/product-audit.js';

export type CreateVariantInput = Omit<NewVariant, 'productId'>;
export interface UpdateVariantInput {
  price?: number;
  status?: VariantStatus;
}

/** Biến thể của Sản phẩm trong Back-office: tạo kèm dòng tồn kho, đổi Giá bán (BR-PRC-05), archive. */
@Injectable()
export class AdminProductVariantService {
  constructor(
    private readonly products: ProductRepository,
    private readonly options: ProductOptionService,
    private readonly pricing: PricingService,
    private readonly inventory: InventoryService,
    private readonly transactionRunner: TransactionRunner,
    private readonly suits: AdminSuitService,
    private readonly publishState: ProductPublishStateService,
    private readonly audit: AuditLog,
    private readonly clock: Clock,
  ) {}

  async createVariant(productId: string, dto: CreateVariantInput, actorUserId: string): Promise<VariantWithOptions> {
    await this.findProductOrThrow(productId);
    await this.assertSelectable(dto.sizeId, dto.colorId);

    // Pre-check cho message rõ ràng; UK sku và UK (product, size, color) ở DB
    // vẫn là chốt chặn thật khi 2 request chạy đồng thời (adapter đổi P2002 sang cùng message).
    const [skuTaken, comboTaken] = await Promise.all([
      this.products.findVariantIdBySku(dto.sku),
      this.products.findVariantIdByOptions(productId, dto.sizeId, dto.colorId),
    ]);
    if (skuTaken) throw new ConflictError(`SKU "${dto.sku}" already exists`);
    if (comboTaken) throw new ConflictError('This product already has a variant with this size and color');

    // Variant và inventory (quantity=0) phải cùng tồn tại hoặc cùng không.
    return this.transactionRunner.run(async () => {
      // Khoá Sản phẩm: lần đổi sang Bộ vest đồng thời thấy Biến thể này hoặc lần tạo này thấy Bộ vest (BR-CAT-26.1).
      if ((await this.products.findById(productId, { lockForUpdate: true }))?.garmentType === 'SUIT') {
        throw new InvalidInputError('A suit has no variants of its own: add variants to its jacket, trousers or waistcoat');
      }
      const created = await this.products.createVariant({ ...dto, productId });
      await this.inventory.createEmptyLevel(created.id);
      await this.recordAudit(actorUserId, 'variant.create', created.id, { after: auditSnapshot(created, VARIANT_AUDIT_FIELDS) });
      return created;
    });
  }

  async updateVariant(productId: string, variantId: string, dto: UpdateVariantInput, actorUserId: string): Promise<VariantWithOptions> {
    const current = await this.findVariantOrThrow(productId, variantId);
    // where chỉ theo variantId: findVariantOrThrow() đã xác nhận đúng cặp
    // (variantId, productId) và không route nào đổi được productId của variant.
    const { price, status } = dto;
    const statusChanged = status !== undefined && status !== current.status;

    // Đổi trạng thái đi qua cùng đường khoá với setVariantStatus: BR-CAT-20.5 kiểm trên đúng dữ liệu sẽ ghi.
    // Mọi lần sửa trong giao dịch để dòng audit cùng commit (ticket 89).
    return this.transactionRunner.run(async () => {
      if (statusChanged) await this.products.findById(productId, { lockForUpdate: true });
      let before: ProductVariant = current;
      if (price !== undefined) {
        before = (await this.products.findVariant(productId, variantId, { lockForUpdate: true })) ?? current;
        await this.pricing.assertPriceAboveSalePrices(variantId, price, this.clock.now());
      }
      const result = await this.products.updateVariant(variantId, dto);
      if (status === 'ARCHIVED' && statusChanged) await this.assertStillPublishable(productId);
      await this.recordAudit(actorUserId, 'variant.update', variantId, auditChanges(before, result, VARIANT_AUDIT_FIELDS));
      return result;
    });
  }

  async setVariantStatus(productId: string, variantId: string, status: VariantStatus, actorUserId: string): Promise<VariantWithOptions> {
    const variant = await this.findVariantOrThrow(productId, variantId);
    const action = status === 'ARCHIVED' ? 'variant.archive' : 'variant.unarchive';
    return this.transactionRunner.run(async () => {
      // Đã ở trạng thái đích: không ghi Biến thể, vẫn một dòng audit với diff rỗng (Q12).
      const result =
        variant.status === status ? await this.products.findVariantWithOptions(variantId) : await this.applyStatus(productId, variantId, status);
      await this.recordAudit(actorUserId, action, variantId, auditChanges(variant, result, VARIANT_AUDIT_FIELDS));
      return result;
    });
  }

  private async applyStatus(productId: string, variantId: string, status: VariantStatus): Promise<VariantWithOptions> {
    await this.products.findById(productId, { lockForUpdate: true });
    const result = await this.products.updateVariant(variantId, { status });
    if (status === 'ARCHIVED') await this.assertStillPublishable(productId);
    return result;
  }

  /** Một dòng `audit_logs` cho Biến thể, trong giao dịch đang mở (ADR 0005, ticket 89). */
  private recordAudit(actorUserId: string, action: string, entityId: string, changes: Pick<AuditEntry, 'before' | 'after'>): Promise<void> {
    return this.audit.record({ actorUserId, action, entityType: VARIANT_AUDIT_ENTITY, entityId, ...changes });
  }

  /**
   * BR-CAT-20.5: archive Biến thể cuối của Sản phẩm `active` chỉ còn Hàng có sẵn, hoặc của món làm Bộ vest `active` mất
   * Phương thức bán hợp lệ cuối, bị từ chối; giao dịch hoàn tác lần ghi.
   */
  private async assertStillPublishable(productId: string): Promise<void> {
    const product = await this.products.findById(productId);
    if (product) await this.publishState.assertPublishable(product);
    await this.suits.assertSuitsStillPublishable(productId);
  }

  /** Biến thể mới chỉ được chọn size/màu đang hiển thị; biến thể cũ dùng mục đã ẩn vẫn chạy bình thường. */
  private async assertSelectable(sizeId: string, colorId: string): Promise<void> {
    const [size, color] = await Promise.all([this.options.findSize(sizeId), this.options.findColor(colorId)]);
    if (!size || size.isHidden) throw new InvalidInputError(`Size #${sizeId} does not exist or is hidden`);
    if (!color || color.isHidden) throw new InvalidInputError(`Color #${colorId} does not exist or is hidden`);
  }

  private async findProductOrThrow(id: string): Promise<void> {
    if (!(await this.products.findById(id))) {
      throw new NotFoundError(`Product #${id} not found`);
    }
  }

  private async findVariantOrThrow(productId: string, variantId: string): Promise<ProductVariant> {
    const variant = await this.products.findVariant(productId, variantId);
    if (!variant) {
      throw new NotFoundError(`Variant #${variantId} not found on product #${productId}`);
    }
    return variant;
  }
}
