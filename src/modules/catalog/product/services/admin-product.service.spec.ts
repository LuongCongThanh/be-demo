import { ConflictError, InvalidInputError, NotFoundError } from '#src/common/errors/business-errors.js';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { PRODUCT_TEST_ACTOR, type ProductResponseServices } from '#src/modules/catalog/product/testing/product-response-services.js';
import { productTestServices } from '#src/modules/catalog/product/testing/product-test-services.js';

describe('AdminProductService', () => {
  let service: ProductResponseServices['admin'];
  const prismaMock = {
    category: { findUnique: vi.fn(), count: vi.fn() },
    product: {
      findUnique: vi.fn(),
      create: vi.fn(),
      findMany: vi.fn(),
      count: vi.fn(),
      update: vi.fn(),
      delete: vi.fn(),
    },
    productVariant: {
      findUnique: vi.fn(),
      create: vi.fn(),
      findFirst: vi.fn(),
      findMany: vi.fn(),
      count: vi.fn(),
      update: vi.fn(),
      delete: vi.fn(),
    },
    $transaction: vi.fn(),
    $queryRaw: vi.fn(),
  };

  beforeEach(() => {
    service = productTestServices(prismaMock).admin;
    vi.clearAllMocks();
    prismaMock.$transaction.mockImplementation((callback: (tx: unknown) => unknown) => callback(prismaMock));
    prismaMock.category.count.mockResolvedValue(0);
  });

  describe('create', () => {
    it('throws NotFoundError when categoryId does not exist', async () => {
      prismaMock.category.findUnique.mockResolvedValue(null);

      await expect(service.create({ name: 'Áo thun', categoryId: 'missing-category-id', weightGrams: 100, gender: 'UNISEX' })).rejects.toThrow(
        NotFoundError,
      );
      expect(prismaMock.product.create).not.toHaveBeenCalled();
    });

    it('throws ConflictError when the slug already exists', async () => {
      prismaMock.category.findUnique.mockResolvedValue({ id: 'cat-1' });
      prismaMock.product.findUnique.mockResolvedValue({ id: 'existing-product', slug: 'ao-thun' });

      await expect(service.create({ name: 'Áo Thun', categoryId: 'cat-1', weightGrams: 100, gender: 'UNISEX' })).rejects.toThrow(ConflictError);
      expect(prismaMock.product.create).not.toHaveBeenCalled();
    });

    it('generates the correct slug from name and calls prisma.product.create', async () => {
      prismaMock.category.findUnique.mockResolvedValue({ id: 'cat-1' });
      prismaMock.product.findUnique.mockResolvedValue(null);
      prismaMock.product.create.mockResolvedValue({ id: 'p1', name: 'Áo Thun', slug: 'ao-thun', categoryId: 'cat-1' });

      const result = await service.create({ name: 'Áo Thun', categoryId: 'cat-1', weightGrams: 100, gender: 'UNISEX' });

      expect(prismaMock.product.create).toHaveBeenCalledWith({
        data: { name: 'Áo Thun', categoryId: 'cat-1', weightGrams: 100, gender: 'UNISEX', slug: 'ao-thun' },
      });
      expect(result.slug).toBe('ao-thun');
    });

    // Tên chỉ gồm ký tự đặc biệt/dấu câu (vd. "!!!") không bị @IsNotEmpty()
    // chặn (đã trim ở DTO, chuỗi trimmed không rỗng) nhưng slugify() trả về
    // "" — phải chặn ở service, nếu không product đầu tiên kiểu này sẽ có
    // slug rỗng và mọi tên "vô nghĩa" khác sau đó bị báo trùng tên sai.
    it('throws InvalidInputError when name produces an empty slug', async () => {
      prismaMock.category.findUnique.mockResolvedValue({ id: 'cat-1' });

      await expect(service.create({ name: '!!!', categoryId: 'cat-1', weightGrams: 100, gender: 'UNISEX' })).rejects.toThrow(InvalidInputError);
      expect(prismaMock.product.findUnique).not.toHaveBeenCalled();
      expect(prismaMock.product.create).not.toHaveBeenCalled();
    });
  });

  describe('leaf-only assignment (BR-CAT-32, ADR 0033)', () => {
    it('BR-CAT-32: takes the category tree lock before the leaf check and the write', async () => {
      prismaMock.category.findUnique.mockResolvedValue({ id: 'leaf' });
      prismaMock.product.findUnique.mockResolvedValue(null);
      prismaMock.product.create.mockResolvedValue({ id: 'p1', slug: 'ao-thun', categoryId: 'leaf' });

      await service.create({ name: 'Áo Thun', categoryId: 'leaf', weightGrams: 100, gender: 'UNISEX' });

      const lock = prismaMock.$queryRaw.mock.invocationCallOrder[0];
      expect(lock).toBeLessThan(prismaMock.category.count.mock.invocationCallOrder[0]);
      expect(prismaMock.category.count.mock.invocationCallOrder[0]).toBeLessThan(prismaMock.product.create.mock.invocationCallOrder[0]);
    });

    it('BR-CAT-32: rejects a category with children with 400 and saves nothing', async () => {
      prismaMock.category.findUnique.mockResolvedValue({ id: 'parent' });
      prismaMock.category.count.mockResolvedValue(2);

      await expect(service.create({ name: 'Áo Thun', categoryId: 'parent', weightGrams: 100, gender: 'UNISEX' })).rejects.toThrow(InvalidInputError);
      expect(prismaMock.product.create).not.toHaveBeenCalled();
    });

    it('BR-CAT-32: rejects moving a product to a category with children with 400', async () => {
      prismaMock.product.findUnique.mockResolvedValueOnce({ id: 'p1', name: 'Áo', slug: 'ao', categoryId: 'leaf' });
      prismaMock.category.findUnique.mockResolvedValue({ id: 'parent' });
      prismaMock.category.count.mockResolvedValue(1);

      await expect(service.update('p1', { categoryId: 'parent' })).rejects.toThrow(InvalidInputError);
      expect(prismaMock.product.update).not.toHaveBeenCalled();
    });

    it('BR-CAT-32: an update without categoryId does not check the leaf rule', async () => {
      prismaMock.product.findUnique.mockResolvedValueOnce({
        id: 'p1',
        name: 'Áo',
        slug: 'ao',
        categoryId: 'legacy-parent',
        readyToWearEnabled: true,
        bespokeEnabled: false,
      });
      prismaMock.product.update.mockResolvedValue({ id: 'p1' });

      await service.update('p1', { description: 'mới' });

      // Chỉ khoá dòng Sản phẩm; khoá cây Danh mục không được lấy.
      expect(prismaMock.$queryRaw).toHaveBeenCalledTimes(1);
      expect(prismaMock.category.count).not.toHaveBeenCalled();
      expect(prismaMock.product.update).toHaveBeenCalledWith({ where: { id: 'p1' }, data: { description: 'mới' } });
    });
  });

  describe('findOne', () => {
    it('throws NotFoundError when not found', async () => {
      prismaMock.product.findUnique.mockResolvedValue(null);
      await expect(service.findOne('missing-id')).rejects.toThrow(NotFoundError);
    });
  });

  describe('update', () => {
    it('regenerates the slug when name changes, excluding the record being updated from the duplicate check', async () => {
      prismaMock.product.findUnique
        .mockResolvedValueOnce({ id: 'p1', name: 'Áo cũ', slug: 'ao-cu', categoryId: 'cat-1', readyToWearEnabled: true, bespokeEnabled: false }) // pre-fetch trong update()
        .mockResolvedValueOnce({ id: 'p1', slug: 'ao-moi' }); // check trùng slug mới — trùng chính nó, phải bỏ qua
      prismaMock.product.update.mockResolvedValue({ id: 'p1', name: 'Áo mới', slug: 'ao-moi' });

      const result = await service.update('p1', { name: 'Áo mới' });

      expect(prismaMock.product.update).toHaveBeenCalledWith({
        where: { id: 'p1' },
        data: { name: 'Áo mới', slug: 'ao-moi' },
      });
      expect(result.slug).toBe('ao-moi');
    });

    it('throws InvalidInputError when the new name produces an empty slug', async () => {
      prismaMock.product.findUnique.mockResolvedValueOnce({
        id: 'p1',
        name: 'Áo cũ',
        slug: 'ao-cu',
        categoryId: 'cat-1',
      }); // findOne() pre-fetch trong update()

      await expect(service.update('p1', { name: '!!!' })).rejects.toThrow(InvalidInputError);
      expect(prismaMock.product.update).not.toHaveBeenCalled();
    });
  });
});

describe('ADR 0005: every Product and Variant write is audited (ticket 89)', () => {
  const product = (over: Record<string, unknown> = {}) => ({
    id: 'p1',
    categoryId: 'cat-1',
    name: 'Áo',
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
    ...over,
  });
  const variant = (over: Record<string, unknown> = {}) => ({
    id: 'v1',
    productId: 'p1',
    sku: 'AO-M',
    sizeId: 's1',
    colorId: 'c1',
    price: 100000n,
    status: 'ACTIVE',
    size: { id: 's1', code: 'M', name: 'M' },
    color: { id: 'c1', code: 'WHT', name: 'Trắng', hex: '#FFFFFF' },
    ...over,
  });

  function setup() {
    const prisma = {
      category: { findUnique: vi.fn().mockResolvedValue({ id: 'cat-1' }), count: vi.fn().mockResolvedValue(0) },
      product: { findUnique: vi.fn(), create: vi.fn(), update: vi.fn(), count: vi.fn() },
      productVariant: { findUnique: vi.fn().mockResolvedValue(null), findFirst: vi.fn(), create: vi.fn(), update: vi.fn(), count: vi.fn() },
      productImage: { findMany: vi.fn().mockResolvedValue([]) },
      productFabric: { count: vi.fn().mockResolvedValue(0) },
      suitComponent: { count: vi.fn().mockResolvedValue(0), findMany: vi.fn().mockResolvedValue([]) },
      inventory: { create: vi.fn() },
      size: { findUnique: vi.fn().mockResolvedValue({ id: 's1', isHidden: false }) },
      color: { findUnique: vi.fn().mockResolvedValue({ id: 'c1', isHidden: false }) },
      $queryRaw: vi.fn().mockResolvedValue([]),
      $transaction: vi.fn(),
    };
    prisma.$transaction.mockImplementation((callback: (tx: unknown) => unknown) => callback(prisma));
    return { prisma, ...productTestServices(prisma) };
  }

  it('create records the new Product with the actor', async () => {
    const h = setup();
    h.prisma.product.findUnique.mockResolvedValue(null);
    h.prisma.product.create.mockResolvedValue(product());

    await h.admin.create({ name: 'Áo', categoryId: 'cat-1', weightGrams: 250, gender: 'MEN' });

    expect(h.audit.entries).toEqual([
      expect.objectContaining({ actorUserId: PRODUCT_TEST_ACTOR, action: 'product.create', entityType: 'product', entityId: 'p1' }),
    ]);
    expect(h.audit.entries[0].after).toMatchObject({ name: 'Áo', slug: 'ao', status: 'DRAFT', categoryId: 'cat-1' });
  });

  it('update records only the changed fields', async () => {
    const h = setup();
    h.prisma.product.findUnique.mockResolvedValue(product());
    h.prisma.product.update.mockResolvedValue(product({ description: 'Vải lanh' }));

    await h.admin.update('p1', { description: 'Vải lanh' });

    expect(h.audit.entries).toEqual([
      expect.objectContaining({ action: 'product.update', entityId: 'p1', before: { description: null }, after: { description: 'Vải lanh' } }),
    ]);
  });

  it('archive records the status change; archiving an ARCHIVED product still records one row with empty changes (Q12)', async () => {
    const h = setup();
    h.prisma.product.findUnique.mockResolvedValueOnce(product()).mockResolvedValue(product({ status: 'ARCHIVED' }));
    h.prisma.product.update.mockResolvedValue(product({ status: 'ARCHIVED' }));

    await h.admin.archive('p1');
    await h.admin.archive('p1');

    expect(h.audit.entries.map(({ action, before, after }) => ({ action, before, after }))).toEqual([
      { action: 'product.archive', before: { status: 'DRAFT' }, after: { status: 'ARCHIVED' } },
      { action: 'product.archive', before: {}, after: {} },
    ]);
  });

  it('a rejected Product write (404, 400) records nothing', async () => {
    const h = setup();
    h.prisma.product.findUnique
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce(product())
      .mockResolvedValue(product({ status: 'ACTIVE' }));

    await expect(h.admin.archive('missing')).rejects.toThrow(NotFoundError);
    await expect(h.admin.unarchive('p1')).rejects.toThrow(InvalidInputError);
    await expect(h.admin.update('p1', { status: 'DRAFT' })).rejects.toThrow(InvalidInputError);
    expect(h.audit.entries).toEqual([]);
  });

  it('variant create, price change and archive each record one row on the variant', async () => {
    const h = setup();
    h.prisma.product.findUnique.mockResolvedValue(product());
    h.prisma.productVariant.create.mockResolvedValue(variant());
    h.prisma.productVariant.findFirst.mockResolvedValue(variant());
    h.prisma.productVariant.update.mockResolvedValueOnce(variant({ price: 120000n })).mockResolvedValueOnce(variant({ status: 'ARCHIVED' }));

    await h.variants.createVariant('p1', { sku: 'AO-M', sizeId: 's1', colorId: 'c1', price: 100000 });
    await h.variants.updateVariant('p1', 'v1', { price: 120000 });
    await h.variants.setVariantStatus('p1', 'v1', 'ARCHIVED');

    expect(h.audit.entries.map(({ action, entityType, entityId, before, after }) => ({ action, entityType, entityId, before, after }))).toEqual([
      expect.objectContaining({ action: 'variant.create', entityType: 'variant', entityId: 'v1' }),
      { action: 'variant.update', entityType: 'variant', entityId: 'v1', before: { price: 100000 }, after: { price: 120000 } },
      { action: 'variant.archive', entityType: 'variant', entityId: 'v1', before: { status: 'ACTIVE' }, after: { status: 'ARCHIVED' } },
    ]);
    expect(h.audit.entries[0].after).toMatchObject({ sku: 'AO-M', price: 100000, status: 'ACTIVE' });
  });

  it('variant unarchive records one variant.unarchive row with the status change', async () => {
    const h = setup();
    h.prisma.product.findUnique.mockResolvedValue(product());
    h.prisma.productVariant.findFirst.mockResolvedValue(variant({ status: 'ARCHIVED' }));
    h.prisma.productVariant.update.mockResolvedValue(variant());

    await h.variants.setVariantStatus('p1', 'v1', 'ACTIVE');

    expect(h.audit.entries).toEqual([
      expect.objectContaining({
        action: 'variant.unarchive',
        entityType: 'variant',
        entityId: 'v1',
        before: { status: 'ARCHIVED' },
        after: { status: 'ACTIVE' },
      }),
    ]);
  });

  it('a duplicate SKU (409) records nothing', async () => {
    const h = setup();
    h.prisma.product.findUnique.mockResolvedValue(product());
    h.prisma.productVariant.findUnique.mockResolvedValueOnce({ id: 'other' });

    await expect(h.variants.createVariant('p1', { sku: 'AO-M', sizeId: 's1', colorId: 'c1', price: 100000 })).rejects.toThrow(ConflictError);
    expect(h.audit.entries).toEqual([]);
  });
});
