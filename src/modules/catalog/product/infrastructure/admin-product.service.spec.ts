import { ConflictError, InvalidInputError, NotFoundError } from '#src/common/errors/business-errors.js';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { AdminProductService } from '#src/modules/catalog/product/application/admin-product.service.js';
import { productTestServices } from '#src/modules/catalog/product/infrastructure/testing/product-test-services.js';

describe('AdminProductService', () => {
  let service: AdminProductService;
  const prismaMock = {
    category: { findUnique: vi.fn() },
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
  };

  beforeEach(() => {
    service = productTestServices(prismaMock).admin;
    vi.clearAllMocks();
  });

  describe('create', () => {
    it('throws NotFoundError when categoryId does not exist', async () => {
      prismaMock.category.findUnique.mockResolvedValue(null);

      await expect(
        service.create({ name: 'Áo thun', categoryId: 'missing-category-id', weightGrams: 100, gender: 'UNISEX' }),
      ).rejects.toThrow(NotFoundError);
      expect(prismaMock.product.create).not.toHaveBeenCalled();
    });

    it('throws ConflictError when the slug already exists', async () => {
      prismaMock.category.findUnique.mockResolvedValue({ id: 'cat-1' });
      prismaMock.product.findUnique.mockResolvedValue({ id: 'existing-product', slug: 'ao-thun' });

      await expect(
        service.create({ name: 'Áo Thun', categoryId: 'cat-1', weightGrams: 100, gender: 'UNISEX' }),
      ).rejects.toThrow(ConflictError);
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

      await expect(
        service.create({ name: '!!!', categoryId: 'cat-1', weightGrams: 100, gender: 'UNISEX' }),
      ).rejects.toThrow(InvalidInputError);
      expect(prismaMock.product.findUnique).not.toHaveBeenCalled();
      expect(prismaMock.product.create).not.toHaveBeenCalled();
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
        .mockResolvedValueOnce({ id: 'p1', name: 'Áo cũ', slug: 'ao-cu', categoryId: 'cat-1' }) // pre-fetch trong update()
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
