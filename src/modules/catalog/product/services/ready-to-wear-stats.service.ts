import { Injectable } from '@nestjs/common';
import { InventoryService } from '#src/modules/inventory/services/inventory.service.js';
import type { VariantStatus } from '#src/modules/catalog/product/models/product.model.js';
import type { ReadyToWearStats } from '#src/modules/catalog/product/models/ready-to-wear-stats.js';

/**
 * Giá và "còn hàng" của Hàng có sẵn: chỉ Biến thể ACTIVE, còn hàng khi ít nhất một Biến thể có tồn khả dụng > 0 (qua
 * `InventoryService`). `priceOf` chọn giá hiển thị (Giá áp dụng ở storefront, Giá bán ở Admin).
 */
@Injectable()
export class ReadyToWearStatsService {
  constructor(private readonly inventory: InventoryService) {}

  async of<V extends { id: string; status?: VariantStatus }>(variants: V[], priceOf: (variant: V) => number): Promise<ReadyToWearStats> {
    const active = variants.filter((variant) => (variant.status ?? 'ACTIVE') === 'ACTIVE');
    if (active.length === 0) return { prices: [], inStock: false };
    const levels = await this.inventory.getAvailability(active.map((variant) => variant.id));
    return { prices: active.map(priceOf), inStock: levels.some((level) => level.availableQuantity > 0) };
  }
}
