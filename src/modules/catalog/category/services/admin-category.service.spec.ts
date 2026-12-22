import { ConflictError, InvalidInputError, NotFoundError } from '#src/common/errors/business-errors.js';
import { Test } from '@nestjs/testing';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { Prisma } from '#src/generated/prisma/client.js';
import { categoryTranslations } from '#src/modules/catalog/category/data/prisma/category-prisma-selects.js';
import { categoryRepositoryProviders } from '#src/modules/catalog/category/testing/category-test-providers.js';
import { AdminCategoryService } from '#src/modules/catalog/category/services/admin-category.service.js';
import { InMemoryAuditLog } from '#src/infrastructure/audit/testing/in-memory-audit-log.js';

const ACTOR = '00000000-0000-4000-8000-0000000000ad';

describe('AdminCategoryService', () => {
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

  let audit: InMemoryAuditLog;

  beforeEach(async () => {
    audit = new InMemoryAuditLog();
    const moduleRef = await Test.createTestingModule({
      providers: [AdminCategoryService, ...categoryRepositoryProviders(prismaMock, audit)],
    }).compile();

    service = moduleRef.get(AdminCategoryService);
    vi.clearAllMocks();
    prismaMock.$transaction.mockImplementation((callback) => callback(prismaMock));
  });

  describe('create', () => {
    it('generates a slug and creates a category with an English translation row', async () => {
      prismaMock.category.findUnique.mockResolvedValue(null);
      prismaMock.category.create.mockResolvedValue({ id: '1', name: 'Shoes', slug: 'shoes', description: null });

      const result = await service.create({ name: 'Shoes' }, ACTOR);

      expect(prismaMock.category.findUnique).toHaveBeenCalledWith(expect.objectContaining({ where: { slug: 'shoes' } }));
      expect(prismaMock.category.create).toHaveBeenCalledWith({
        data: {
          name: 'Shoes',
          slug: 'shoes',
          translations: { create: { locale: 'en', name: null, status: 'PENDING', enableGeneration: 0 } },
        },
        include: categoryTranslations,
      });
      expect(result.slug).toBe('shoes');
    });

    it('rejects duplicate names and empty slugs', async () => {
      prismaMock.category.findUnique.mockResolvedValue({ id: 'existing', name: 'Shoes', slug: 'shoes' });
      await expect(service.create({ name: 'Shoes' }, ACTOR)).rejects.toThrow(ConflictError);

      await expect(service.create({ name: '!!!' }, ACTOR)).rejects.toThrow(InvalidInputError);
      expect(prismaMock.category.create).not.toHaveBeenCalled();
    });

    it('maps a concurrent slug uniqueness violation to a conflict', async () => {
      prismaMock.category.findUnique.mockResolvedValue(null);
      prismaMock.category.create.mockRejectedValue(
        new Prisma.PrismaClientKnownRequestError('Unique constraint failed', {
          code: 'P2002',
          clientVersion: 'test',
          meta: { target: ['slug'] },
        }),
      );

      await expect(service.create({ name: 'Shoes' }, ACTOR)).rejects.toThrow(ConflictError);
    });
  });

  describe('findAll', () => {
    it('returns paginated data and metadata', async () => {
      prismaMock.category.findMany.mockResolvedValue([{ id: '1', name: 'Shoes', slug: 'shoes' }]);
      prismaMock.category.count.mockResolvedValue(1);

      const result = await service.findAll({ page: 1, limit: 20 });

      expect(prismaMock.category.findMany).toHaveBeenCalledWith({
        skip: 0,
        take: 20,
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        include: categoryTranslations,
      });
      expect(result).toEqual({
        data: [{ id: '1', name: 'Shoes', slug: 'shoes' }],
        meta: { page: 1, limit: 20, total: 1, totalPages: 1 },
      });
    });

    it('computes the offset for later pages', async () => {
      prismaMock.category.findMany.mockResolvedValue([]);
      prismaMock.category.count.mockResolvedValue(45);

      await service.findAll({ page: 3, limit: 20 });

      expect(prismaMock.category.findMany).toHaveBeenCalledWith(expect.objectContaining({ skip: 40, take: 20 }));
    });
  });

  describe('findOne', () => {
    it('returns an existing category', async () => {
      prismaMock.category.findUnique.mockResolvedValue({ id: '1', name: 'Shoes', slug: 'shoes' });
      await expect(service.findOne('1')).resolves.toEqual({ id: '1', name: 'Shoes', slug: 'shoes' });
    });

    it('throws NotFoundError when the category does not exist', async () => {
      prismaMock.category.findUnique.mockResolvedValue(null);
      await expect(service.findOne('missing-id')).rejects.toThrow(NotFoundError);
    });
  });

  describe('a parent never holds products (BR-CAT-32)', () => {
    const existing: Record<string, string | null> = { shop: null, child: null, empty: null };
    const products: Record<string, number> = { shop: 2, child: 0, empty: 0 };

    beforeEach(() => {
      prismaMock.category.findUnique.mockImplementation(async ({ where }: { where: { id?: string; slug?: string } }) => {
        if (!where.id || !(where.id in existing)) return null;
        return { id: where.id, parentId: existing[where.id], sourceVersion: 0, translations: [{ locale: 'en', revision: 0 }] };
      });
      prismaMock.product.count.mockImplementation(async ({ where }: { where: { categoryId: string } }) => products[where.categoryId] ?? 0);
      prismaMock.category.create.mockResolvedValue({ id: 'new', name: 'Ao', slug: 'ao' });
      prismaMock.category.update.mockResolvedValue({ id: 'child' });
    });

    it('BR-CAT-32: creating a child under a category holding products returns 409 under the tree lock and moves nothing', async () => {
      await expect(service.create({ name: 'Ao', parentId: 'shop' }, ACTOR)).rejects.toThrow(ConflictError);
      await expect(service.create({ name: 'Ao', parentId: 'shop' }, ACTOR)).rejects.toThrow(
        'Category has 2 product(s) — reassign them before adding subcategories',
      );
      expect(prismaMock.category.create).not.toHaveBeenCalled();
      expect(prismaMock.$queryRaw.mock.invocationCallOrder[0]).toBeLessThan(prismaMock.product.count.mock.invocationCallOrder[0]);
    });

    it('BR-CAT-32: moving a category under a category holding products returns 409', async () => {
      await expect(service.update('child', { parentId: 'shop' }, ACTOR)).rejects.toThrow(ConflictError);
      expect(prismaMock.category.update).not.toHaveBeenCalled();
    });

    it('BR-CAT-32: creates or moves a child under an empty category', async () => {
      await service.create({ name: 'Ao', parentId: 'empty' }, ACTOR);
      await service.update('child', { parentId: 'empty' }, ACTOR);
      expect(prismaMock.category.create).toHaveBeenCalledTimes(1);
      expect(prismaMock.category.update).toHaveBeenCalledTimes(1);
    });
  });

  describe('ADR 0005: every Category write is audited in its transaction (ticket 89)', () => {
    const stored = {
      id: 'c1',
      parentId: null,
      name: 'Áo',
      slug: 'ao',
      description: null,
      nameEn: null,
      sortOrder: 0,
      isVisible: true,
      thumbnailStorageKey: null,
      bannerStorageKey: null,
      sourceVersion: 0,
      translations: [{ locale: 'en', revision: 0, status: 'PENDING' }],
    };

    it('create records category.create with the created fields and the actor', async () => {
      prismaMock.category.findUnique.mockResolvedValue(null);
      prismaMock.category.create.mockResolvedValue(stored);

      await service.create({ name: 'Áo' }, ACTOR);

      expect(audit.entries).toEqual([
        expect.objectContaining({
          actorUserId: ACTOR,
          action: 'category.create',
          entityType: 'category',
          entityId: 'c1',
          after: expect.objectContaining({ name: 'Áo', slug: 'ao', isVisible: true }),
        }),
      ]);
    });

    it('update records only the changed fields, also when the parent does not move', async () => {
      prismaMock.category.findUnique.mockResolvedValueOnce(stored);
      prismaMock.category.update.mockResolvedValue({ ...stored, sortOrder: 3 });

      await service.update('c1', { sortOrder: 3 }, ACTOR);

      expect(audit.entries).toEqual([
        expect.objectContaining({ action: 'category.update', entityId: 'c1', before: { sortOrder: 0 }, after: { sortOrder: 3 } }),
      ]);
    });

    it('remove records category.delete with the removed fields', async () => {
      prismaMock.category.findUnique.mockResolvedValueOnce(stored);
      prismaMock.category.count.mockResolvedValue(0);
      prismaMock.product.count.mockResolvedValue(0);
      prismaMock.category.delete.mockResolvedValue(stored);

      await service.remove('c1', ACTOR);

      expect(audit.entries).toEqual([
        expect.objectContaining({ action: 'category.delete', entityId: 'c1', before: expect.objectContaining({ name: 'Áo' }) }),
      ]);
    });

    it('a rejected write records nothing', async () => {
      prismaMock.category.findUnique.mockResolvedValue({ id: 'taken' });
      await expect(service.create({ name: 'Áo' }, ACTOR)).rejects.toThrow(ConflictError);

      prismaMock.category.findUnique.mockResolvedValueOnce(stored);
      prismaMock.category.count.mockResolvedValue(1);
      await expect(service.remove('c1', ACTOR)).rejects.toThrow(ConflictError);

      expect(audit.entries).toEqual([]);
    });
  });
});
