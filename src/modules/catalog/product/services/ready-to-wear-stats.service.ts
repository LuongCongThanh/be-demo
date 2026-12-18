import { Injectable } from '@nestjs/common';
import { InventoryService } from '#src/modules/inventory/services/inventory.service.js';
import type { VariantStatus } from '#src/modules/catalog/product/models/product.model.js';
import type { ReadyToWearStats } from '#src/modules/catalog/product/models/ready-to-wear-stats.model.js';

@Injectable()
export class ReadyToWearStatsService {
  constructor(private readonly inventory: InventoryService) {}

  async calculate<V extends { id: string; status?: VariantStatus }>(variants: V[], priceOf: (variant: V) => number): Promise<ReadyToWearStats> {
    const active = variants.filter((variant) => (variant.status ?? 'ACTIVE') === 'ACTIVE');
    if (active.length === 0) return { prices: [], inStock: false };
    const levels = await this.inventory.getAvailability(active.map((variant) => variant.id));
    return { prices: active.map(priceOf), inStock: levels.some((level) => level.availableQuantity > 0) };
  }
}
