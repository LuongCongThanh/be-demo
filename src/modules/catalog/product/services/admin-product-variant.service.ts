import { Injectable } from '@nestjs/common';
import { ConflictError, InvalidInputError, NotFoundError } from '#src/common/errors/business-errors.js';
import { TransactionRunner } from '#src/infrastructure/database/transaction-runner.port.js';
import { InventoryService } from '#src/modules/inventory/services/inventory.service.js';
import { PricingService } from '#src/modules/catalog/pricing/services/pricing.service.js';
import { ProductOptionService } from '#src/modules/catalog/product-option/services/product-option.service.js';
import { ProductRepository, type NewVariant } from '#src/modules/catalog/product/services/contracts/product.repository.js';
import { AdminSuitService } from '#src/modules/catalog/product/services/admin-suit.service.js';
import { assertPublishable } from '#src/modules/catalog/product/models/product-offering.rules.js';
import type { ProductVariant, VariantStatus } from '#src/modules/catalog/product/models/product.model.js';
import type { VariantResponseDto } from '#src/modules/catalog/product/api/dto/variant-response.dto.js';
import { toVariantResponse } from '#src/modules/catalog/product/api/mappers/variant-response.mapper.js';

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
  ) {}

  async createVariant(productId: string, dto: CreateVariantInput): Promise<VariantResponseDto> {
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
    const variant = await this.transactionRunner.run(async () => {
      // Khoá Sản phẩm: lần đổi sang Bộ vest đồng thời thấy Biến thể này hoặc lần tạo này thấy Bộ vest (BR-CAT-26.1).
      await this.products.lockProduct(productId);
      if ((await this.products.findById(productId))?.garmentType === 'SUIT') {
        throw new InvalidInputError('A suit has no variants of its own: add variants to its jacket, trousers or waistcoat');
      }
      const created = await this.products.createVariant({ ...dto, productId });
      await this.inventory.createEmptyLevel(created.id);
      return created;
    });
    return toVariantResponse(variant);
  }

  async updateVariant(productId: string, variantId: string, dto: UpdateVariantInput): Promise<VariantResponseDto> {
    const current = await this.findVariantOrThrow(productId, variantId);
    // where chỉ theo variantId: findVariantOrThrow() đã xác nhận đúng cặp
    // (variantId, productId) và không route nào đổi được productId của variant.
    const { price, status } = dto;
    const statusChanged = status !== undefined && status !== current.status;
    if (price === undefined && !statusChanged) return toVariantResponse(await this.products.updateVariant(variantId, dto));

    // Đổi trạng thái đi qua cùng đường khoá với setVariantStatus: BR-CAT-20.5 kiểm trên đúng dữ liệu sẽ ghi.
    const variant = await this.transactionRunner.run(async () => {
      if (statusChanged) await this.products.lockProduct(productId);
      if (price !== undefined) {
        await this.products.lockVariant(variantId);
        await this.pricing.assertPriceAboveSalePrices(variantId, price, new Date());
      }
      const result = await this.products.updateVariant(variantId, dto);
      if (status === 'ARCHIVED' && statusChanged) await this.assertStillPublishable(productId);
      return result;
    });
    return toVariantResponse(variant);
  }

  async setVariantStatus(productId: string, variantId: string, status: VariantStatus): Promise<VariantResponseDto> {
    const variant = await this.findVariantOrThrow(productId, variantId);
    if (variant.status === status) return toVariantResponse(await this.products.findVariantWithOptions(variantId));
    const updated = await this.transactionRunner.run(async () => {
      await this.products.lockProduct(productId);
      const result = await this.products.updateVariant(variantId, { status });
      if (status === 'ARCHIVED') await this.assertStillPublishable(productId);
      return result;
    });
    return toVariantResponse(updated);
  }

  /**
   * BR-CAT-20.5: archive Biến thể cuối của Sản phẩm `active` chỉ còn Hàng có sẵn, hoặc của món làm Bộ vest `active` mất
   * Phương thức bán hợp lệ cuối, bị từ chối; giao dịch hoàn tác lần ghi.
   */
  private async assertStillPublishable(productId: string): Promise<void> {
    const product = await this.products.findById(productId);
    if (product?.status === 'ACTIVE') assertPublishable({ ...product, ...(await this.products.publishCounts(product)) });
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
