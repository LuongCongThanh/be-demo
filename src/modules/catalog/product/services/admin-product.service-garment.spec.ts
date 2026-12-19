import { beforeEach, describe, expect, it, vi } from 'vitest';
import { InvalidInputError } from '#src/common/errors/business-errors.js';
import { imageKeys, productTestServices } from '#src/modules/catalog/product/testing/product-test-services.js';

const row = (over: Record<string, unknown> = {}) => ({
  id: 'p1',
  categoryId: 'cat',
  name: 'Ao',
  slug: 'ao',
  gender: 'MEN',
  garmentType: null,
  fit: null,
  status: 'DRAFT',
  publishedAt: null,
  weightGrams: 250,
  readyToWearEnabled: true,
  bespokeEnabled: false,
  bespokePriceFrom: null,
  ...over,
});

function setup() {
  const prisma = {
    product: {
      findUnique: vi.fn(),
      create: vi.fn((a: { data: Record<string, unknown> }) => ({ ...row(), garmentType: null, fit: null, ...a.data })),
      update: vi.fn((a: { data: Record<string, unknown> }) => ({ ...row(), ...a.data })),
    },
    category: { findUnique: vi.fn().mockResolvedValue({ id: 'cat' }), count: vi.fn().mockResolvedValue(0) },
    productVariant: { count: vi.fn().mockResolvedValue(1) },
    // Ticket 83: Sản phẩm không là món của Bộ vest nào.
    suitComponent: { count: vi.fn().mockResolvedValue(0) },
    productImage: { findMany: vi.fn().mockResolvedValue(imageKeys(3)) },
    inventory: { findMany: vi.fn().mockResolvedValue([]) },
    $transaction: vi.fn((fn: (t: unknown) => unknown) => fn(prisma)),
    $queryRaw: vi.fn().mockResolvedValue([]),
  };
  return { prisma, ...productTestServices(prisma) };
}

describe('AdminProductService — garment type and fit (BR-CAT-22)', () => {
  let h: ReturnType<typeof setup>;
  beforeEach(() => {
    h = setup();
  });

  it('BR-CAT-22: creating without garment type and fit leaves both null [TC-GARMENT-001]', async () => {
    h.prisma.product.findUnique.mockResolvedValue(null);
    const created = await h.admin.create({ name: 'Ao', categoryId: 'cat', weightGrams: 100, gender: 'UNISEX' });

    expect(created).toMatchObject({ garmentType: null, fit: null });
    expect(h.prisma.product.create.mock.calls[0][0].data).not.toHaveProperty('garmentType');
  });

  it('BR-CAT-22: creating a garment type with gender UNISEX is rejected and not saved [TC-GARMENT-003]', async () => {
    await expect(h.admin.create({ name: 'Ao', categoryId: 'cat', weightGrams: 100, gender: 'UNISEX', garmentType: 'SHIRT' })).rejects.toThrow(
      InvalidInputError,
    );
    expect(h.prisma.product.create).not.toHaveBeenCalled();
  });

  it('BR-CAT-22: updating gender to KIDS on a garment product is rejected [TC-GARMENT-003]', async () => {
    h.prisma.product.findUnique.mockResolvedValue(row({ garmentType: 'SHIRT', fit: 'SLIM' }));
    await expect(h.admin.update('p1', { gender: 'KIDS' })).rejects.toThrow(InvalidInputError);
    expect(h.prisma.product.update).not.toHaveBeenCalled();
  });

  it('BR-CAT-22: a DRAFT without fit can be saved, publishing it is rejected [TC-GARMENT-004]', async () => {
    h.prisma.product.findUnique.mockResolvedValue(row({ garmentType: 'SHIRT' }));
    await expect(h.admin.update('p1', { name: undefined, garmentType: 'JACKET' })).resolves.toMatchObject({
      garmentType: 'JACKET',
      fit: null,
      status: 'DRAFT',
    });
    expect(h.prisma.product.update.mock.calls[0][0].data).toEqual({ name: undefined, garmentType: 'JACKET' });
    await expect(h.admin.update('p1', { status: 'ACTIVE' })).rejects.toThrow(InvalidInputError);
    expect(h.prisma.product.update).toHaveBeenCalledTimes(1);
  });

  it('BR-CAT-22: an ACTIVE product cannot lose its fit [TC-GARMENT-004]', async () => {
    h.prisma.product.findUnique.mockResolvedValue(row({ garmentType: 'SHIRT', fit: 'SLIM', status: 'ACTIVE' }));
    await expect(h.admin.update('p1', { fit: null })).rejects.toThrow(InvalidInputError);
    // Ticket 83 Q5: Sản phẩm đã có Biến thể không đổi sang Bộ vest (Bộ vest không cần Phom nhưng không có Biến thể riêng).
    await expect(h.admin.update('p1', { garmentType: 'SUIT', fit: null })).rejects.toThrow(/cannot become a suit/);
  });

  it('BR-CAT-22: unarchive without fit is rejected, with fit it succeeds [TC-GARMENT-004]', async () => {
    h.prisma.product.findUnique.mockResolvedValue(row({ garmentType: 'TROUSERS', status: 'ARCHIVED' }));
    await expect(h.admin.unarchive('p1')).rejects.toThrow(InvalidInputError);
    expect(h.prisma.product.update).not.toHaveBeenCalled();

    h.prisma.product.findUnique.mockResolvedValue(row({ garmentType: 'TROUSERS', fit: 'LOOSE', status: 'ARCHIVED' }));
    await expect(h.admin.unarchive('p1')).resolves.toMatchObject({ status: 'ACTIVE' });
  });

  it('BR-CAT-22: unarchive checks the fit on the read it writes from, not on an earlier read [TC-GARMENT-004]', async () => {
    h.prisma.product.findUnique
      .mockResolvedValueOnce(row({ garmentType: 'TROUSERS', fit: 'LOOSE', status: 'ARCHIVED' }))
      .mockResolvedValue(row({ garmentType: 'TROUSERS', fit: null, status: 'ARCHIVED' }));

    await expect(h.admin.unarchive('p1')).rejects.toThrow(InvalidInputError);
    expect(h.prisma.product.update).not.toHaveBeenCalled();
  });
});
