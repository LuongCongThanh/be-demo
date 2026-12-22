import { ConflictError, NotFoundError } from '#src/common/errors/business-errors.js';
import { Test } from '@nestjs/testing';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { Prisma } from '#src/generated/prisma/client.js';
import { categoryRepositoryProviders } from '#src/modules/catalog/category/testing/category-test-providers.js';
import { AdminCategoryService } from '#src/modules/catalog/category/services/admin-category.service.js';

const ACTOR = '00000000-0000-4000-8000-0000000000ad';

describe('AdminCategoryService remove', () => {
  let service: AdminCategoryService;
  const prismaMock = {
    category: {
      create: vi.fn(),
      findMany: vi.fn(),
      findUnique: vi.fn(),
      update: vi.fn(),
      delete: vi.fn(),
      count: vi.fn(),
    },
    $queryRaw: vi.fn().mockResolvedValue([]),
    $transaction: vi.fn(),
    categoryLanguage: { findMany: vi.fn().mockResolvedValue([]), findUnique: vi.fn(), update: vi.fn() },
    categoryTranslation: {
      findMany: vi.fn(),
      findUnique: vi.fn(),
      findUniqueOrThrow: vi.fn(),
      create: vi.fn(),
      update: vi.fn(),
      updateMany: vi.fn(),
      upsert: vi.fn(),
    },
    product: { count: vi.fn() },
  };

  beforeEach(async () => {
    const moduleRef = await Test.createTestingModule({
      providers: [AdminCategoryService, ...categoryRepositoryProviders(prismaMock)],
    }).compile();

    service = moduleRef.get(AdminCategoryService);
    vi.clearAllMocks();
    prismaMock.$transaction.mockImplementation((callback) => callback(prismaMock));
    prismaMock.category.count.mockResolvedValue(0);
    prismaMock.product.count.mockResolvedValue(0);
    // `remove` đọc Danh mục trước để có `before` cho audit (ticket 89).
    prismaMock.category.findUnique.mockResolvedValue({ id: '1', name: 'Shoes', slug: 'shoes', translations: [] });
  });

  it('rejects categories that still have subcategories', async () => {
    prismaMock.category.count.mockResolvedValue(2);

    await expect(service.remove('1', ACTOR)).rejects.toThrow(ConflictError);
    expect(prismaMock.category.delete).not.toHaveBeenCalled();
  });

  it('deletes an empty leaf and checks products in every state', async () => {
    prismaMock.category.delete.mockResolvedValue(undefined);

    await service.remove('1', ACTOR);

    expect(prismaMock.product.count).toHaveBeenCalledWith({ where: { categoryId: '1' } });
    expect(prismaMock.category.delete).toHaveBeenCalledWith({ where: { id: '1' } });
  });

  it('rejects categories referenced by products', async () => {
    prismaMock.product.count.mockResolvedValue(3);

    await expect(service.remove('1', ACTOR)).rejects.toThrow(ConflictError);
    expect(prismaMock.category.delete).not.toHaveBeenCalled();
  });

  it('returns NotFoundError when the category does not exist and deletes nothing', async () => {
    prismaMock.category.findUnique.mockResolvedValue(null);

    await expect(service.remove('missing-id', ACTOR)).rejects.toThrow(NotFoundError);
    expect(prismaMock.category.delete).not.toHaveBeenCalled();
  });

  it('maps a foreign-key race during delete to a conflict', async () => {
    prismaMock.category.delete.mockRejectedValue(
      new Prisma.PrismaClientKnownRequestError('Foreign key constraint failed', {
        code: 'P2003',
        clientVersion: 'test',
      }),
    );

    await expect(service.remove('1', ACTOR)).rejects.toThrow(ConflictError);
  });
});
