import { describe, expect, it } from 'vitest';
import type { Product } from '#src/modules/catalog/product/models/product.model.js';
import { toProductOfferings, toProductResponse } from '#src/modules/catalog/product/api/mappers/product-offering.mapper.js';

const product = (overrides: Partial<Product> = {}): Product => ({
  id: 'p1',
  categoryId: 'c1',
  name: 'Suit',
  slug: 'suit',
  description: null,
  weightGrams: 800,
  gender: 'MEN',
  garmentType: null,
  fit: null,
  status: 'ACTIVE',
  readyToWearEnabled: true,
  bespokeEnabled: false,
  bespokePriceFrom: null,
  publishedAt: null,
  createdAt: new Date(0),
  updatedAt: new Date(0),
  ...overrides,
});

describe('product offering mapper', () => {
  it('BR-CAT-20.1: carries a readyToWear block and a bespoke block with enabled flags and VND numbers', () => {
    const offerings = toProductOfferings(product({ bespokeEnabled: true, bespokePriceFrom: 3_500_000n }), {
      prices: [200_000, 150_000],
      inStock: true,
    });

    expect(offerings).toEqual({
      readyToWear: { enabled: true, minPrice: 150_000, maxPrice: 200_000, inStock: true },
      bespoke: { enabled: true, priceFrom: 3_500_000 },
    });
  });

  it('BR-CAT-20.1: a bespoke-only product has no ready-to-wear prices and no stock label', () => {
    const offerings = toProductOfferings(product({ readyToWearEnabled: false, bespokeEnabled: true, bespokePriceFrom: 1n }), {
      prices: [],
      inStock: false,
    });

    expect(offerings.readyToWear).toEqual({ enabled: false, minPrice: null, maxPrice: null, inStock: null });
    expect(offerings.bespoke).toEqual({ enabled: true, priceFrom: 1 });
  });

  it('BR-CAT-08: inStock is false when every active variant has no stock, and null when stats were not loaded', () => {
    expect(toProductOfferings(product(), { prices: [100_000], inStock: false }).readyToWear.inStock).toBe(false);
    expect(toProductOfferings(product()).readyToWear).toEqual({ enabled: true, minPrice: null, maxPrice: null, inStock: null });
  });

  it('BR-CAT-20.1: a product response drops the storage columns and keeps a nullable weight', () => {
    const response = toProductResponse(product({ weightGrams: null }));

    expect(response).not.toHaveProperty('readyToWearEnabled');
    expect(response).not.toHaveProperty('bespokeEnabled');
    expect(response).not.toHaveProperty('bespokePriceFrom');
    expect(response.weightGrams).toBeNull();
    expect(response.bespoke).toEqual({ enabled: false, priceFrom: null });
  });
});
