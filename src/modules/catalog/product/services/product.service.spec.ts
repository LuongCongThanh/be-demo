import { NotFoundError } from '#src/common/errors/business-errors.js';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { ProductResponseServices } from '#src/modules/catalog/product/testing/product-response-services.js';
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
    fabric: { findMany: vi.fn().mockResolvedValue([]) },
    styleOption: { findMany: vi.fn().mockResolvedValue([]) },
  };
  let service: ProductResponseServices['product'];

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
    // Ticket 81 (US-104 AC4): chi tiết công khai có thêm tuỳ chọn May đo; không Loại trang phục thì chỉ Vải.
    expect(result.bespoke).toEqual({
      enabled: true,
      priceFrom: 2_000_000,
      options: { fabrics: [], fits: null, lapelStyles: null, collarStyles: null },
    });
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

  describe('bespoke options (BR-CAT-25.1, US-104 AC4)', () => {
    const fabricRow = {
      id: 'f1',
      code: 'VBC-110',
      name: 'VBC Super 110',
      composition: '100% len',
      superGrade: 110,
      weightGramsPerMeter: 260,
      pattern: 'SOLID',
      season: 'ALL_SEASON',
      source: 'IN_STORE',
      imageStorageKey: null,
      isHidden: false,
      color: { id: 'c1', code: 'NAVY', name: 'Xanh navy', hex: '#1F2A44' },
    };
    const style = { id: 's1', kind: 'LAPEL', name: 'Ve xuôi', imageStorageKey: null, isHidden: false };
    const bespoke = (garmentType: string | null) => ({
      id: 'p1',
      readyToWearEnabled: false,
      bespokeEnabled: true,
      bespokePriceFrom: 4_500_000n,
      garmentType,
      variants: [],
      images: [],
    });

    beforeEach(() => {
      prisma.fabric.findMany.mockResolvedValue([fabricRow]);
      prisma.styleOption.findMany.mockResolvedValue([style]);
    });

    it.each(['JACKET', 'SUIT'])('BR-CAT-25.1: %s offers fabrics, fits and lapel styles [TC-FAB-009]', async (garmentType) => {
      prisma.product.findFirst.mockResolvedValue(bespoke(garmentType));
      const { bespoke: block } = await service.findOne('p1');
      expect(block).toMatchObject({ enabled: true, priceFrom: 4_500_000 });
      expect(block.options).toEqual({
        fabrics: [expect.objectContaining({ id: 'f1', code: 'VBC-110', imageUrl: null, color: expect.objectContaining({ code: 'NAVY' }) })],
        fits: ['SLIM', 'REGULAR', 'LOOSE'],
        lapelStyles: [{ id: 's1', name: 'Ve xuôi', imageUrl: null, isHidden: false }],
        collarStyles: null,
      });
      expect(prisma.styleOption.findMany.mock.calls[0][0].where).toEqual({ kind: 'LAPEL', isHidden: false });
    });

    it('BR-CAT-25.1: a shirt offers fabrics, fits and collar styles [TC-FAB-009]', async () => {
      prisma.product.findFirst.mockResolvedValue(bespoke('SHIRT'));
      const { options } = (await service.findOne('p1')).bespoke;
      expect(options).toMatchObject({ fits: ['SLIM', 'REGULAR', 'LOOSE'], lapelStyles: null, collarStyles: [expect.objectContaining({ id: 's1' })] });
      expect(prisma.styleOption.findMany.mock.calls[0][0].where).toEqual({ kind: 'COLLAR', isHidden: false });
    });

    it.each(['TROUSERS', 'WAISTCOAT'])('BR-CAT-25.1: %s offers fabrics and fits only [TC-FAB-009]', async (garmentType) => {
      prisma.product.findFirst.mockResolvedValue(bespoke(garmentType));
      const { options } = (await service.findOne('p1')).bespoke;
      expect(options).toMatchObject({ fits: ['SLIM', 'REGULAR', 'LOOSE'], lapelStyles: null, collarStyles: null });
      expect(prisma.styleOption.findMany).not.toHaveBeenCalled();
    });

    it('BR-CAT-25.1: a bespoke product without a garment type offers fabrics only [TC-FAB-009]', async () => {
      prisma.product.findFirst.mockResolvedValue(bespoke(null));
      const { options } = (await service.findOne('p1')).bespoke;
      expect(options).toMatchObject({ fits: null, lapelStyles: null, collarStyles: null });
      expect(options?.fabrics).toHaveLength(1);
    });

    it('BR-CAT-24.3: only visible fabrics of the product list are asked for [TC-FAB-009]', async () => {
      prisma.product.findFirst.mockResolvedValue(bespoke('JACKET'));
      await service.findOne('p1');
      expect(prisma.fabric.findMany.mock.calls[0][0].where).toEqual({ isHidden: false, products: { some: { productId: 'p1' } } });
    });

    it('BR-CAT-25.1: bespoke off returns options null and looks nothing up [TC-FAB-009]', async () => {
      prisma.product.findFirst.mockResolvedValue({ ...bespoke('JACKET'), bespokeEnabled: false, readyToWearEnabled: true });
      expect((await service.findOne('p1')).bespoke.options).toBeNull();
      expect(prisma.fabric.findMany).not.toHaveBeenCalled();
      expect(prisma.styleOption.findMany).not.toHaveBeenCalled();
    });
  });
});
