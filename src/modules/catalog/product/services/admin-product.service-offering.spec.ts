import { beforeEach, describe, expect, it, vi } from 'vitest';
import { InvalidInputError } from '#src/common/errors/business-errors.js';
import { imageKeys, productTestServices } from '#src/modules/catalog/product/testing/product-test-services.js';

const row = (over: Record<string, unknown> = {}) => ({
  id: 'p1',
  categoryId: 'cat',
  name: 'Ao',
  slug: 'ao',
  description: null,
  weightGrams: 250,
  gender: 'MEN',
  garmentType: null,
  fit: null,
  status: 'DRAFT',
  readyToWearEnabled: true,
  bespokeEnabled: false,
  bespokePriceFrom: null,
  publishedAt: null,
  createdAt: new Date(0),
  updatedAt: new Date(0),
  ...over,
});

function setup() {
  const prisma = {
    product: {
      findUnique: vi.fn(),
      create: vi.fn((a: { data: Record<string, unknown> }) => ({ ...row(), ...a.data })),
      update: vi.fn((a: { data: Record<string, unknown> }) => ({ ...row(), ...a.data })),
    },
    category: { findUnique: vi.fn().mockResolvedValue({ id: 'cat' }), count: vi.fn().mockResolvedValue(0) },
    inventory: { findMany: vi.fn().mockResolvedValue([]) },
    productVariant: { count: vi.fn().mockResolvedValue(1) },
    // BR-CAT-20.3 (ticket 81): May đo hợp lệ cần một Vải đang hiện trong danh sách.
    productFabric: { count: vi.fn().mockResolvedValue(1) },
    productImage: { findMany: vi.fn().mockResolvedValue(imageKeys(3)) },
    $transaction: vi.fn((fn: (t: unknown) => unknown) => fn(prisma)),
    $queryRaw: vi.fn().mockResolvedValue([]),
  };
  return { prisma, ...productTestServices(prisma) };
}

const base = { name: 'Ao', categoryId: 'cat', gender: 'MEN' } as const;

describe('AdminProductService — offerings and optional weight (ADR 0019)', () => {
  let h: ReturnType<typeof setup>;
  beforeEach(() => {
    h = setup();
    h.prisma.product.findUnique.mockResolvedValue(null);
  });

  it('BR-CAT-20.1: create stores both flags and Giá từ as bigint and returns the two blocks [TC-OFFER-001]', async () => {
    const created = await h.admin.create({ ...base, readyToWear: { enabled: true }, bespoke: { enabled: true, priceFrom: 3_500_000 } });

    expect(h.prisma.product.create.mock.calls[0][0].data).toMatchObject({
      readyToWearEnabled: true,
      bespokeEnabled: true,
      bespokePriceFrom: 3_500_000n,
    });
    expect(created.bespoke).toEqual({ enabled: true, priceFrom: 3_500_000 });
    expect(created.readyToWear.enabled).toBe(true);
    expect(created).not.toHaveProperty('bespokePriceFrom');
  });

  it('BR-CAT-20.1: create without offerings sends no flag so ready-to-wear keeps its default on', async () => {
    const created = await h.admin.create({ ...base, weightGrams: 100 });

    const data = h.prisma.product.create.mock.calls[0][0].data;
    expect(data).not.toHaveProperty('readyToWearEnabled');
    expect(data).not.toHaveProperty('bespokeEnabled');
    expect(created.readyToWear.enabled).toBe(true);
    expect(created.bespoke).toEqual({ enabled: false, priceFrom: null });
  });

  it('BR-CAT-06: a DRAFT without weight is saved with weightGrams null [TC-OFFER-002]', async () => {
    const created = await h.admin.create({ ...base, weightGrams: null });

    expect(created.weightGrams).toBeNull();
    const data = h.prisma.product.create.mock.calls[0][0].data;
    expect(data.weightGrams).toBeNull();
  });

  it('BR-CAT-20.1: update sets only the offering fields sent, and null clears Giá từ', async () => {
    h.prisma.product.findUnique.mockResolvedValue(row({ bespokeEnabled: true, bespokePriceFrom: 5n }));

    await h.admin.update('p1', { bespoke: { priceFrom: null } });
    expect(h.prisma.product.update.mock.calls[0][0].data).toEqual({ bespokePriceFrom: null });

    await h.admin.update('p1', { readyToWear: { enabled: false } });
    expect(h.prisma.product.update.mock.calls[1][0].data).toEqual({ readyToWearEnabled: false });
  });

  it('BR-CAT-20.1: product detail carries both blocks, with prices and stock only for ready-to-wear', async () => {
    const variant = (id: string, status: string, price: bigint) => ({
      id,
      productId: 'p1',
      sku: id,
      status,
      price,
      sizeId: 's',
      colorId: 'c',
      createdAt: new Date(0),
      updatedAt: new Date(0),
      size: { id: 's', code: 'M', name: 'M' },
      color: { id: 'c', code: 'B', name: 'B', hex: '#000000' },
    });
    h.prisma.product.findUnique.mockResolvedValue({
      ...row({ bespokeEnabled: true, bespokePriceFrom: 9n }),
      variants: [variant('v1', 'ACTIVE', 200_000n), variant('v2', 'ACTIVE', 100_000n), variant('v3', 'ARCHIVED', 1n)],
      images: [],
      fabrics: [],
      suitComponents: [],
    });
    h.prisma.inventory.findMany.mockResolvedValue([{ variantId: 'v1', quantity: 0, reservedQuantity: 0 }]);

    const detail = await h.admin.findOne('p1');

    expect(detail.readyToWear).toEqual({ enabled: true, minPrice: 100_000, maxPrice: 200_000, inStock: false });
    expect(detail.bespoke).toEqual({ enabled: true, priceFrom: 9, fabricIds: [] });
    expect(h.prisma.inventory.findMany).toHaveBeenCalledWith({ where: { variantId: { in: ['v1', 'v2'] } } });
  });

  it('BR-CAT-20.1: a bespoke-only product returns variants [] and no stock label', async () => {
    h.prisma.product.findUnique.mockResolvedValue({
      ...row({ readyToWearEnabled: false, bespokeEnabled: true, bespokePriceFrom: 1n }),
      variants: [],
      images: [],
      fabrics: [],
      suitComponents: [],
    });

    const detail = await h.admin.findOne('p1');

    expect(detail.variants).toEqual([]);
    expect(detail.readyToWear).toEqual({ enabled: false, minPrice: null, maxPrice: null, inStock: null });
    expect(h.prisma.inventory.findMany).not.toHaveBeenCalled();
  });

  describe('BR-CAT-20.5: operations that could leave an ACTIVE product without a valid offering', () => {
    const active = (over: Record<string, unknown> = {}) => row({ status: 'ACTIVE', ...over });

    it('BR-CAT-20: a bespoke-only product with priceFrom publishes without variants or weight [TC-OFFER-005]', async () => {
      h.prisma.product.findUnique.mockResolvedValue(
        row({ readyToWearEnabled: false, bespokeEnabled: true, bespokePriceFrom: 1n, weightGrams: null }),
      );
      h.prisma.productVariant.count.mockResolvedValue(0);

      await expect(h.admin.update('p1', { status: 'ACTIVE' })).resolves.toMatchObject({ status: 'ACTIVE' });
    });

    it.each([
      ['turning off the last valid offering', { readyToWear: { enabled: false } }, active()],
      ['clearing the weight', { weightGrams: null }, active()],
      ['clearing the fit', { fit: null }, active({ garmentType: 'SHIRT', fit: 'SLIM' })],
      [
        'clearing priceFrom of a bespoke-only product',
        { bespoke: { priceFrom: null } },
        active({ readyToWearEnabled: false, bespokeEnabled: true, bespokePriceFrom: 5n }),
      ],
    ])('BR-CAT-20: %s is 400 and not saved [TC-OFFER-005]', async (_label, dto, current) => {
      h.prisma.product.findUnique.mockResolvedValue({ ...current, bespokeEnabled: current.bespokeEnabled ?? false });
      await expect(h.admin.update('p1', dto)).rejects.toThrow(InvalidInputError);
      expect(h.prisma.product.update).not.toHaveBeenCalled();
    });

    it('BR-CAT-20: turning off ready-to-wear is allowed while bespoke stays valid [TC-OFFER-005]', async () => {
      h.prisma.product.findUnique.mockResolvedValue(active({ bespokeEnabled: true, bespokePriceFrom: 5n }));
      await expect(h.admin.update('p1', { readyToWear: { enabled: false } })).resolves.toBeDefined();
    });

    it('BR-CAT-20: an unrelated edit of an ACTIVE product is not re-checked (Q7) [TC-OFFER-005]', async () => {
      h.prisma.product.findUnique.mockResolvedValue(active());
      h.prisma.productVariant.count.mockResolvedValue(0);
      h.prisma.productImage.findMany.mockResolvedValue(imageKeys(0));

      await expect(h.admin.update('p1', { description: 'new' })).resolves.toBeDefined();
      expect(h.prisma.productVariant.count).not.toHaveBeenCalled();
    });

    it('BR-CAT-20.5: an edit on an old ACTIVE product already missing a condition is allowed (Q7) [TC-OFFER-005]', async () => {
      h.prisma.product.findUnique.mockResolvedValue(active({ weightGrams: null }));
      h.prisma.productVariant.count.mockResolvedValue(1);

      await expect(h.admin.update('p1', { fit: null })).resolves.toBeDefined();
      await expect(h.admin.update('p1', { weightGrams: 300 })).resolves.toBeDefined();
    });

    it('BR-CAT-20.5: an edit that makes a publishable ACTIVE product lose the condition is 400 [TC-OFFER-005]', async () => {
      h.prisma.product.findUnique.mockResolvedValue(active());
      h.prisma.productVariant.count.mockResolvedValue(1);

      await expect(h.admin.update('p1', { weightGrams: null })).rejects.toThrow(InvalidInputError);
    });

    it('BR-CAT-20: unarchive without an active variant is 400 [TC-OFFER-005]', async () => {
      h.prisma.product.findUnique.mockResolvedValue(row({ status: 'ARCHIVED' }));
      h.prisma.productVariant.count.mockResolvedValue(0);

      await expect(h.admin.unarchive('p1')).rejects.toThrow(InvalidInputError);
      expect(h.prisma.product.update).not.toHaveBeenCalled();
    });

    it('BR-CAT-20: the count is read in the transaction that writes the status [TC-OFFER-005]', async () => {
      h.prisma.product.findUnique.mockResolvedValue(row());
      await h.admin.update('p1', { status: 'ACTIVE' });

      expect(h.prisma.$transaction).toHaveBeenCalledTimes(1);
      expect(h.prisma.$queryRaw).toHaveBeenCalled();
    });
  });

  describe('BR-CAT-28: a DRAFT saves with minimum data (AC03)', () => {
    it('BR-CAT-28: a DRAFT without weight, fit, variants or images saves [TC-OFFER-006]', async () => {
      h.prisma.product.findUnique.mockResolvedValue(null);
      const created = await h.admin.create({ ...base, garmentType: 'SHIRT', weightGrams: null });
      expect(created).toMatchObject({ status: 'DRAFT', weightGrams: null, garmentType: 'SHIRT', fit: null });

      h.prisma.product.findUnique.mockResolvedValue(row({ garmentType: 'SHIRT' }));
      h.prisma.productVariant.count.mockResolvedValue(0);
      h.prisma.productImage.findMany.mockResolvedValue(imageKeys(0));
      await expect(h.admin.update('p1', { weightGrams: null, fit: null })).resolves.toBeDefined();
      expect(h.prisma.productImage.findMany).not.toHaveBeenCalled();
    });

    it('BR-CAT-28: a DRAFT with bespoke on and no priceFrom saves [TC-OFFER-006]', async () => {
      h.prisma.product.findUnique.mockResolvedValue(null);
      const created = await h.admin.create({ ...base, bespoke: { enabled: true } });
      expect(created.bespoke).toEqual({ enabled: true, priceFrom: null });
    });

    it('BR-CAT-01: turning both offerings off is 400, on create and on update, even for a DRAFT [TC-OFFER-006]', async () => {
      h.prisma.product.findUnique.mockResolvedValue(null);
      await expect(h.admin.create({ ...base, readyToWear: { enabled: false } })).rejects.toThrow(InvalidInputError);
      expect(h.prisma.product.create).not.toHaveBeenCalled();

      h.prisma.product.findUnique.mockResolvedValue(row());
      await expect(h.admin.update('p1', { readyToWear: { enabled: false } })).rejects.toThrow(InvalidInputError);
      expect(h.prisma.product.update).not.toHaveBeenCalled();
    });
  });

  describe('BR-CAT-29: images when publishing (AC05, AC06)', () => {
    it.each([
      [0, false],
      [1, false],
      [2, false],
      [3, true],
    ])('BR-CAT-29: publishing with %s images, allowed=%s [TC-OFFER-007]', async (images, allowed) => {
      h.prisma.product.findUnique.mockResolvedValue(row());
      h.prisma.productImage.findMany.mockResolvedValue(imageKeys(images));

      const call = h.admin.update('p1', { status: 'ACTIVE' });
      if (allowed) await expect(call).resolves.toMatchObject({ status: 'ACTIVE' });
      else await expect(call).rejects.toThrow(InvalidInputError);
    });

    it('BR-CAT-29: images without a valid offering are still 400 [TC-OFFER-007]', async () => {
      h.prisma.product.findUnique.mockResolvedValue(row({ weightGrams: null }));
      h.prisma.productImage.findMany.mockResolvedValue(imageKeys(5));
      await expect(h.admin.update('p1', { status: 'ACTIVE' })).rejects.toThrow(InvalidInputError);
    });

    it('BR-CAT-29: archive keeps the images and unarchive counts them again [TC-OFFER-008]', async () => {
      h.prisma.product.findUnique.mockResolvedValue(row({ status: 'ACTIVE' }));
      await h.admin.archive('p1');
      expect(h.prisma.product.update.mock.calls[0][0].data).toEqual({ status: 'ARCHIVED' });
      expect(h.prisma.productImage).not.toHaveProperty('delete');
      expect(h.prisma.productImage).not.toHaveProperty('deleteMany');

      h.prisma.product.findUnique.mockResolvedValue(row({ status: 'ARCHIVED' }));
      h.prisma.productImage.findMany.mockResolvedValue(imageKeys(3));
      await expect(h.admin.unarchive('p1')).resolves.toMatchObject({ status: 'ACTIVE' });
      expect(h.prisma.productImage.findMany).toHaveBeenCalledWith({
        where: { productId: 'p1' },
        select: { storageKey: true },
        distinct: ['storageKey'],
      });

      h.prisma.product.findUnique.mockResolvedValue(row({ status: 'ARCHIVED' }));
      h.prisma.productImage.findMany.mockResolvedValue(imageKeys(2));
      await expect(h.admin.unarchive('p1')).rejects.toThrow(InvalidInputError);
    });
  });
});
