import { describe, expect, it, vi } from 'vitest';
import { FakeClock } from '#src/infrastructure/clock/testing/fake-clock.js';
import { NotFoundError } from '#src/common/errors/business-errors.js';
import type { ImageStorage } from '#src/infrastructure/storage/storage.port.js';
import type { InventoryService } from '#src/modules/inventory/services/inventory.service.js';
import type { PricedProduct } from '#src/modules/catalog/product/models/product-search.js';
import type { Product } from '#src/modules/catalog/product/models/product.model.js';
import type { ProductStorefrontRepository } from '#src/modules/catalog/product/services/contracts/product-storefront.repository.js';
import { StorefrontProductListService } from '#src/modules/catalog/product/services/storefront-product-list.service.js';

const product = (id: string, readyToWearEnabled: boolean) => ({ id, readyToWearEnabled, images: [] }) as unknown as Product & { images: [] };

function row(id: string, overrides: Partial<PricedProduct> = {}): PricedProduct {
  return {
    id,
    minPrice: 100,
    maxPrice: 200,
    minRegularPrice: 100,
    maxDiscountPercent: 0,
    readyToWearMinPrice: 100,
    readyToWearMaxPrice: 200,
    stockGroups: [],
    ...overrides,
  };
}

function service(rows: PricedProduct[], products: Array<Product & { images: [] }>, available: string[]) {
  const getAvailability = vi.fn(async (ids: string[]) =>
    ids.map((variantId) => ({ variantId, quantity: 1, availableQuantity: available.includes(variantId) ? 1 : 0 })),
  );
  const repository = {
    findCategoryVisibility: async () => [],
    searchPage: async () => rows,
    searchCount: async () => rows.length,
    findWithCardImage: async () => products,
  } as unknown as ProductStorefrontRepository;
  const storage = { publicUrl: () => null } as unknown as ImageStorage;
  const inventory = { getAvailability } as unknown as InventoryService;
  return { list: new StorefrontProductListService(repository, storage, inventory, new FakeClock()), getAvailability };
}

describe('StorefrontProductListService', () => {
  it('BR-CAT-08: reads stock once per page and builds ready-to-wear like the detail [TC-LIST-004]', async () => {
    const { list, getAvailability } = service(
      [
        row('shirt', { stockGroups: [['s-1', 's-2']] }),
        row('suit', { stockGroups: [['j-1'], ['t-1']] }),
        row('bespoke', { minPrice: 900, maxPrice: 900, readyToWearMinPrice: null, readyToWearMaxPrice: null }),
      ],
      [product('shirt', true), product('suit', true), product('bespoke', false)],
      ['s-2', 'j-1'],
    );

    const { data, meta } = await list.findAll({ page: 1, limit: 20 });

    expect(getAvailability).toHaveBeenCalledTimes(1);
    expect(getAvailability).toHaveBeenCalledWith(['s-1', 's-2', 'j-1', 't-1']);
    expect(data.map(({ product: { id }, readyToWear }) => ({ id, readyToWear }))).toEqual([
      { id: 'shirt', readyToWear: { prices: [100, 200], inStock: true } },
      { id: 'suit', readyToWear: { prices: [100, 200], inStock: false } },
      { id: 'bespoke', readyToWear: undefined },
    ]);
    expect(data[2].prices).toEqual({ minPrice: 900, maxPrice: 900, minRegularPrice: 100, maxDiscountPercent: 0 });
    expect(meta.total).toBe(3);
  });

  it('BR-CAT-08: a page without ready-to-wear does not call inventory [TC-LIST-004]', async () => {
    const { list, getAvailability } = service([], [], []);
    expect((await list.findAll({ page: 1, limit: 20 })).data).toEqual([]);
    expect(getAvailability).not.toHaveBeenCalled();
  });

  it('BR-CAT-18: a hidden or unknown category is 404', async () => {
    const { list } = service([], [], []);
    await expect(list.findAll({ page: 1, limit: 20, categoryId: '550e8400-e29b-41d4-a716-446655440000' })).rejects.toBeInstanceOf(NotFoundError);
  });
});
