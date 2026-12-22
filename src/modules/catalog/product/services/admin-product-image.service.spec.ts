import { ConflictError, InvalidInputError, NotFoundError } from '#src/common/errors/business-errors.js';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { Prisma } from '#src/generated/prisma/client.js';
import type { InMemoryAuditLog } from '#src/infrastructure/audit/testing/in-memory-audit-log.js';
import { PRODUCT_TEST_ACTOR, type ProductResponseServices } from '#src/modules/catalog/product/testing/product-response-services.js';
import { imageKeys, productTestServices } from '#src/modules/catalog/product/testing/product-test-services.js';

const storage = {
  publicUrl: vi.fn(() => null),
  signUpload: vi.fn(),
  findImage: vi.fn(async () => ({ bytes: 1024, format: 'jpg' })),
  destroy: vi.fn(async () => undefined),
};

describe('AdminProductImageService', () => {
  const saved = async () => ({ id: 'i1', storageKey: 'products/p1/00000000-0000-4000-8000-000000000001' });
  const tx = {
    productImage: { updateMany: vi.fn(), create: vi.fn(saved), update: vi.fn(saved), deleteMany: vi.fn(), findMany: vi.fn() },
    product: { findUnique: vi.fn() },
    $queryRaw: vi.fn(),
  };
  const prisma = {
    product: { findUnique: vi.fn() },
    color: { findUnique: vi.fn() },
    productImage: { findFirst: vi.fn() },
    $transaction: vi.fn((fn: (t: typeof tx) => unknown) => fn(tx)),
  };
  let service: ProductResponseServices['images'];
  let audit: InMemoryAuditLog;

  beforeEach(() => {
    vi.clearAllMocks();
    ({ images: service, audit } = productTestServices(prisma, storage));
  });

  it('a new primary image demotes the current primary of the same color first', async () => {
    prisma.product.findUnique.mockResolvedValue({ id: 'p1' });
    prisma.color.findUnique.mockResolvedValue({ id: 'c1' });

    await service.create('p1', {
      colorId: 'c1',
      storageKey: 'products/p1/00000000-0000-4000-8000-000000000001',
      isPrimary: true,
    });

    expect(tx.productImage.updateMany).toHaveBeenCalledWith({
      where: { productId: 'p1', colorId: 'c1', isPrimary: true },
      data: { isPrimary: false },
    });
    expect(tx.productImage.create).toHaveBeenCalledWith({
      data: {
        colorId: 'c1',
        storageKey: 'products/p1/00000000-0000-4000-8000-000000000001',
        isPrimary: true,
        productId: 'p1',
      },
    });
  });

  it('a non-primary image does not demote anything', async () => {
    prisma.product.findUnique.mockResolvedValue({ id: 'p1' });
    prisma.color.findUnique.mockResolvedValue({ id: 'c1' });

    await service.create('p1', { colorId: 'c1', storageKey: 'products/p1/00000000-0000-4000-8000-000000000001' });

    expect(tx.productImage.updateMany).not.toHaveBeenCalled();
  });

  it('rejects a missing product (404) or unknown color (400)', async () => {
    prisma.product.findUnique.mockResolvedValueOnce(null);
    prisma.color.findUnique.mockResolvedValueOnce({ id: 'c1' });
    await expect(service.create('p1', { colorId: 'c1', storageKey: 'products/p1/00000000-0000-4000-8000-000000000001' })).rejects.toThrow(
      NotFoundError,
    );

    prisma.product.findUnique.mockResolvedValueOnce({ id: 'p1' });
    prisma.color.findUnique.mockResolvedValueOnce(null);
    await expect(service.create('p1', { colorId: 'c1', storageKey: 'products/p1/00000000-0000-4000-8000-000000000001' })).rejects.toThrow(
      InvalidInputError,
    );
  });

  it('maps a concurrent primary collision (P2002) to 409', async () => {
    prisma.product.findUnique.mockResolvedValue({ id: 'p1' });
    prisma.color.findUnique.mockResolvedValue({ id: 'c1' });
    tx.productImage.create.mockRejectedValueOnce(new Prisma.PrismaClientKnownRequestError('dup', { code: 'P2002', clientVersion: 'x' }));

    await expect(
      service.create('p1', {
        colorId: 'c1',
        storageKey: 'products/p1/00000000-0000-4000-8000-000000000001',
        isPrimary: true,
      }),
    ).rejects.toThrow(ConflictError);
  });

  it('promoting an image demotes only when it was not primary already', async () => {
    prisma.productImage.findFirst.mockResolvedValueOnce({ id: 'i1', colorId: 'c1', isPrimary: false });
    await service.update('p1', 'i1', { isPrimary: true });
    expect(tx.productImage.updateMany).toHaveBeenCalledTimes(1);

    prisma.productImage.findFirst.mockResolvedValueOnce({ id: 'i1', colorId: 'c1', isPrimary: true });
    await service.update('p1', 'i1', { isPrimary: true });
    expect(tx.productImage.updateMany).toHaveBeenCalledTimes(1);
  });

  it('BR-CAT-05: a shared image skips the color lookup and demotes only the shared primary', async () => {
    prisma.product.findUnique.mockResolvedValue({ id: 'p1' });

    await service.create('p1', { storageKey: 'products/p1/00000000-0000-4000-8000-000000000001', isPrimary: true });

    expect(prisma.color.findUnique).not.toHaveBeenCalled();
    expect(tx.productImage.updateMany).toHaveBeenCalledWith({
      where: { productId: 'p1', colorId: null, isPrimary: true },
      data: { isPrimary: false },
    });
    expect(tx.productImage.create).toHaveBeenCalledWith({
      data: { colorId: null, storageKey: 'products/p1/00000000-0000-4000-8000-000000000001', isPrimary: true, productId: 'p1' },
    });
  });

  it('BR-CAT-05: promoting a shared image demotes the shared primary, not a color primary', async () => {
    prisma.productImage.findFirst.mockResolvedValueOnce({ id: 'i1', colorId: null, isPrimary: false });

    await service.update('p1', 'i1', { isPrimary: true });

    expect(tx.productImage.updateMany).toHaveBeenCalledWith({
      where: { productId: 'p1', colorId: null, isPrimary: true },
      data: { isPrimary: false },
    });
  });

  it('update 404s for an image of another product', async () => {
    prisma.productImage.findFirst.mockResolvedValue(null);
    await expect(service.update('p1', 'i1', {})).rejects.toThrow(NotFoundError);
  });

  const found = () =>
    prisma.productImage.findFirst.mockResolvedValueOnce({ id: 'i1', storageKey: 'products/p1/00000000-0000-4000-8000-000000000001' });

  it('remove is scoped by product and 404s when nothing was deleted', async () => {
    tx.product.findUnique.mockResolvedValue({ status: 'DRAFT' });
    found();
    prisma.productImage.findFirst.mockResolvedValueOnce(null);
    tx.productImage.deleteMany.mockResolvedValueOnce({ count: 1 });

    await service.remove('p1', 'i1');
    expect(tx.productImage.deleteMany).toHaveBeenCalledWith({ where: { id: 'i1', productId: 'p1' } });
    await expect(service.remove('p1', 'i2')).rejects.toThrow(NotFoundError);
  });

  describe('BR-CAT-29 / Q12: deleting an image of an ACTIVE product', () => {
    it.each([
      [3, false],
      [4, true],
    ])('BR-CAT-29: %s images before the delete, allowed=%s [TC-OFFER-007]', async (count, allowed) => {
      tx.product.findUnique.mockResolvedValue({ status: 'ACTIVE' });
      tx.productImage.findMany.mockResolvedValue(imageKeys(count - 1));
      tx.productImage.deleteMany.mockResolvedValue({ count: 1 });
      found();

      const call = service.remove('p1', 'i1');
      if (allowed) await expect(call).resolves.toBeUndefined();
      else await expect(call).rejects.toThrow(InvalidInputError);
      expect(tx.$queryRaw).toHaveBeenCalledTimes(1); // product row lock, owned by ProductRepository
      expect(tx.productImage.deleteMany).toHaveBeenCalledTimes(allowed ? 1 : 0);
      expect(tx.productImage.findMany).toHaveBeenCalledWith(
        expect.objectContaining({ where: { productId: 'p1', id: { not: 'i1' } }, distinct: ['storageKey'] }),
      );
    });

    it.each(['DRAFT', 'ARCHIVED'])('BR-CAT-29: a %s product may drop below 3 images [TC-OFFER-007]', async (status) => {
      tx.product.findUnique.mockResolvedValue({ status });
      tx.productImage.deleteMany.mockResolvedValue({ count: 1 });
      found();

      await expect(service.remove('p1', 'i1')).resolves.toBeUndefined();
      expect(tx.productImage.findMany).not.toHaveBeenCalled();
    });
  });

  describe('ADR 0005: every Product image write is audited, presign is not (ticket 89)', () => {
    const KEY = 'products/p1/00000000-0000-4000-8000-000000000001';
    const image = (over: Record<string, unknown> = {}) => ({
      id: 'i1',
      productId: 'p1',
      colorId: null,
      storageKey: KEY,
      altText: null,
      sortOrder: 0,
      isPrimary: false,
      ...over,
    });

    it('create records the new image; presign records nothing', async () => {
      prisma.product.findUnique.mockResolvedValue({ id: 'p1' });
      tx.productImage.create.mockResolvedValueOnce(image());
      storage.signUpload.mockReturnValue({ url: 'u', fields: {} });

      await service.presign('p1', {});
      await service.create('p1', { storageKey: KEY });

      expect(audit.entries).toEqual([
        expect.objectContaining({ actorUserId: PRODUCT_TEST_ACTOR, action: 'product-image.create', entityType: 'product-image', entityId: 'i1' }),
      ]);
      expect(audit.entries[0].after).toMatchObject({ productId: 'p1', storageKey: KEY, isPrimary: false });
    });

    it('update records only the changed fields', async () => {
      prisma.productImage.findFirst.mockResolvedValueOnce(image());
      tx.productImage.update.mockResolvedValueOnce(image({ altText: 'Mặt trước' }));

      await service.update('p1', 'i1', { altText: 'Mặt trước' });

      expect(audit.entries).toEqual([
        expect.objectContaining({ action: 'product-image.update', entityId: 'i1', before: { altText: null }, after: { altText: 'Mặt trước' } }),
      ]);
    });

    it('remove records the deleted image; a delete that hits nothing (404) records nothing', async () => {
      tx.product.findUnique.mockResolvedValue({ status: 'DRAFT' });
      prisma.productImage.findFirst.mockResolvedValueOnce(image()).mockResolvedValueOnce(image({ id: 'i2' }));
      tx.productImage.deleteMany.mockResolvedValueOnce({ count: 1 }).mockResolvedValueOnce({ count: 0 });

      await service.remove('p1', 'i1');
      await expect(service.remove('p1', 'i2')).rejects.toThrow(NotFoundError);

      expect(audit.entries).toEqual([
        expect.objectContaining({ action: 'product-image.delete', entityId: 'i1', before: expect.objectContaining({ storageKey: KEY }) }),
      ]);
    });
  });
});
