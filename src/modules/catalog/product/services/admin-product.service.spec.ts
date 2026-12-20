import { ConflictError, InvalidInputError, NotFoundError } from '#src/common/errors/business-errors.js';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { ProductResponseServices } from '#src/modules/catalog/product/testing/product-response-services.js';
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
