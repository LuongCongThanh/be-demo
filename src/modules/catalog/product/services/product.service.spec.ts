import { NotFoundError } from '#src/common/errors/business-errors.js';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { ProductService } from '#src/modules/catalog/product/services/product.service.js';
import { productTestServices } from '#src/modules/catalog/product/testing/product-test-services.js';

const variant = {
  id: 'v1',
  productId: 'p1',
  sizeId: 's1',
  colorId: 'c1',
  sku: 'TSHIRT-M',
  price: 199000n,
  status: 'ACTIVE',
  size: { id: 's1', code: 'M', name: 'M' },
  color: { id: 'c1', code: 'WHT', name: 'Trắng', hex: '#FFFFFF' },
};

describe('ProductService (storefront)', () => {
  const prisma = {
    product: { findMany: vi.fn(), count: vi.fn(), findFirst: vi.fn() },
    productVariant: { findMany: vi.fn(), count: vi.fn(), findFirst: vi.fn() },
    salePrice: { findMany: vi.fn().mockResolvedValue([]) },
    inventory: { findMany: vi.fn().mockResolvedValue([]) },
  };
  let service: ProductService;

  beforeEach(() => {
    vi.clearAllMocks();
    service = productTestServices(prisma).product;
  });

  it('findOne returns ACTIVE variants with integer prices', async () => {
    prisma.product.findFirst.mockResolvedValue({ id: 'p1', readyToWearEnabled: true, variants: [variant], images: [] });

    const result = await service.findOne('p1');

    expect(result.variants[0]).toMatchObject({ price: 199000, size: { code: 'M' } });
    expect(result.variants[0]).not.toHaveProperty('sizeId');
  });

  it('BR-CAT-01: a product with ready-to-wear off shows no variants on the storefront', async () => {
    prisma.product.findFirst.mockResolvedValue({ id: 'p1', readyToWearEnabled: false, bespokeEnabled: true, variants: [variant], images: [] });

    expect((await service.findOne('p1')).variants).toEqual([]);
  });

  it('BR-CAT-22: findOne returns garmentType and fit [TC-GARMENT-006]', async () => {
    prisma.product.findFirst.mockResolvedValue({ id: 'p1', garmentType: 'SHIRT', fit: 'SLIM', variants: [], images: [] });

    expect(await service.findOne('p1')).toMatchObject({ garmentType: 'SHIRT', fit: 'SLIM' });
  });

  it('BR-CAT-08: inStock is false when every active variant has zero available stock [TC-OFFER-004]', async () => {
    prisma.product.findFirst.mockResolvedValue({
      id: 'p1',
      readyToWearEnabled: true,
      bespokeEnabled: false,
      bespokePriceFrom: null,
      variants: [variant],
      images: [],
    });
    prisma.inventory.findMany.mockResolvedValue([{ variantId: 'v1', quantity: 3, reservedQuantity: 3 }]);

    expect((await service.findOne('p1')).readyToWear).toEqual({ enabled: true, minPrice: 199000, maxPrice: 199000, inStock: false });

    prisma.inventory.findMany.mockResolvedValue([{ variantId: 'v1', quantity: 3, reservedQuantity: 2 }]);
    expect((await service.findOne('p1')).readyToWear.inStock).toBe(true);
  });

  it('BR-CAT-08: a bespoke-only product carries no out-of-stock label and needs no stock lookup [TC-OFFER-004]', async () => {
    prisma.product.findFirst.mockResolvedValue({
      id: 'p1',
      readyToWearEnabled: false,
      bespokeEnabled: true,
      bespokePriceFrom: 2_000_000n,
      variants: [],
      images: [],
    });

    const result = await service.findOne('p1');

    expect(result.readyToWear).toEqual({ enabled: false, minPrice: null, maxPrice: null, inStock: null });
    expect(result.bespoke).toEqual({ enabled: true, priceFrom: 2_000_000 });
    expect(result.variants).toEqual([]);
    expect(prisma.inventory.findMany).not.toHaveBeenCalled();
  });

  it('findOne throws 404 for a hidden or missing product', async () => {
    prisma.product.findFirst.mockResolvedValue(null);
    await expect(service.findOne('p1')).rejects.toThrow(NotFoundError);
  });

  it('findAllVariants 404s when the product is not visible', async () => {
    prisma.product.findFirst.mockResolvedValue(null);
    await expect(service.findAllVariants('p1', { page: 1, limit: 20 })).rejects.toThrow(NotFoundError);
  });

  it('findAllVariants maps variants for a visible product', async () => {
    prisma.product.findFirst.mockResolvedValue({ id: 'p1' });
    prisma.productVariant.findMany.mockResolvedValue([variant]);
    prisma.productVariant.count.mockResolvedValue(1);

    const result = await service.findAllVariants('p1', { page: 1, limit: 20 });

    expect(result.data[0].price).toBe(199000);
  });

  it('findOneVariant requires an ACTIVE variant of an ACTIVE product', async () => {
    prisma.productVariant.findFirst.mockResolvedValueOnce(variant).mockResolvedValueOnce(null);

    await expect(service.findOneVariant('p1', 'v1')).resolves.toMatchObject({ id: 'v1', price: 199000 });
    expect(prisma.productVariant.findFirst.mock.calls[0][0].where).toMatchObject({
      status: 'ACTIVE',
      product: { status: 'ACTIVE' },
    });
    await expect(service.findOneVariant('p1', 'v2')).rejects.toThrow(NotFoundError);
  });
});
