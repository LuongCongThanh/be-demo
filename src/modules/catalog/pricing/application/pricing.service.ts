import { Injectable } from '@nestjs/common';
import { ConflictError } from '#src/common/errors/business-errors.js';
import { SalePriceRepository } from '#src/modules/catalog/pricing/application/ports/sale-price.repository.js';
import type { ActiveSalePrice } from '#src/modules/catalog/pricing/domain/sale-price.model.js';

/** Service công khai của feature pricing cho các feature khác trong `catalog` (product, `CatalogService`). */
@Injectable()
export class PricingService {
  constructor(private readonly salePrices: SalePriceRepository) {}

  findActiveSalePrices(variantIds: string[], at: Date): Promise<Map<string, ActiveSalePrice>> {
    return this.salePrices.findActive(variantIds, at);
  }

  /**
   * BR-PRC-05: Giá bán mới phải lớn hơn mọi Giá khuyến mãi đang hoặc sắp hiệu lực của Biến thể;
   * Admin sửa Giá khuyến mãi trước. Gọi trong giao dịch đã khoá dòng Biến thể.
   */
  async assertPriceAboveSalePrices(variantId: string, newPrice: number, at: Date): Promise<void> {
    const blocking = await this.salePrices.findBlockingPrice(variantId, BigInt(newPrice), at);
    if (blocking !== null) {
      throw new ConflictError(
        `Price must stay above the current or upcoming sale price (${Number(blocking)}); change the sale price first`,
      );
    }
  }
}
