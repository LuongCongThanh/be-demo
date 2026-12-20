import { describe, expect, it, vi } from 'vitest';
import type { InventoryService } from '#src/modules/inventory/services/inventory.service.js';
import { ReadyToWearStatsService } from '#src/modules/catalog/product/services/ready-to-wear-stats.service.js';

function statsWith(levels: { variantId: string; availableQuantity: number }[]) {
  const getAvailability = vi.fn().mockResolvedValue(levels);
  return { service: new ReadyToWearStatsService({ getAvailability } as unknown as InventoryService), getAvailability };
}

describe('ReadyToWearStatsService', () => {
  it('BR-CAT-08: prices and stock come from ACTIVE variants only [TC-LAYER-002]', async () => {
    const { service, getAvailability } = statsWith([{ variantId: 'v1', availableQuantity: 2 }]);
    const variants = [
      { id: 'v1', status: 'ACTIVE' as const, price: 100 },
      { id: 'v2', status: 'ARCHIVED' as const, price: 50 },
    ];

    expect(await service.of(variants, (variant) => variant.price)).toEqual({ prices: [100], inStock: true });
    expect(getAvailability).toHaveBeenCalledWith(['v1']);
  });

  it('BR-CAT-08: no ACTIVE variant gives no price, out of stock, and no stock lookup [TC-LAYER-002]', async () => {
    const { service, getAvailability } = statsWith([]);

    expect(await service.of([{ id: 'v2', status: 'ARCHIVED' as const, price: 50 }], (variant) => variant.price)).toEqual({
      prices: [],
      inStock: false,
    });
    expect(getAvailability).not.toHaveBeenCalled();
  });

  it('BR-CAT-08: every ACTIVE variant at zero available stock is out of stock [TC-LAYER-002]', async () => {
    const { service } = statsWith([{ variantId: 'v1', availableQuantity: 0 }]);

    expect((await service.of([{ id: 'v1', price: 100 }], (variant) => variant.price)).inStock).toBe(false);
  });
});
