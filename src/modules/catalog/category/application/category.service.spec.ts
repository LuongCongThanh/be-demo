import { InvalidInputError, NotFoundError } from '#src/common/errors/business-errors.js';
import { describe, expect, it, vi } from 'vitest';
import { CategoryService } from '#src/modules/catalog/category/application/category.service.js';
import { CategoryRepository } from '#src/modules/catalog/category/application/ports/category.repository.js';
import type { CategoryDeleteResult } from '#src/modules/catalog/category/application/ports/category.repository.js';
import type { CategoryWithTranslations } from '#src/modules/catalog/category/domain/models/category.model.js';

const base = {
  sourceVersion: 0,
  nameEn: null,
  translationStatus: 'PENDING' as const,
  translationVersion: 0,
  translationLeaseUntil: null,
  translations: [],
  thumbnailStorageKey: null,
  bannerStorageKey: null,
  description: null,
  sortOrder: 0,
  createdAt: new Date(0),
  updatedAt: new Date(0),
};

describe('CategoryService (storefront)', () => {
  const repository = {
    findAllCategoriesWithTranslations: vi.fn().mockResolvedValue([
      { ...base, id: 'root', parentId: null, name: 'Root', slug: 'root', isVisible: true },
      { ...base, id: 'hidden', parentId: 'root', name: 'Hidden', slug: 'hidden', isVisible: false },
    ]),
  };
  const service = new CategoryService(repository as unknown as CategoryRepository);

  it('returns the visible tree from a single query', async () => {
    const tree = await service.tree();
    expect(tree).toEqual([
      {
        category: expect.objectContaining({ id: 'root', name: 'Root', slug: 'root' }),
        children: [],
      },
    ]);
    expect(repository.findAllCategoriesWithTranslations).toHaveBeenCalledTimes(1);
  });

  it('findVisible returns a visible category and 404s a hidden one', async () => {
    await expect(service.findVisible('root')).resolves.toMatchObject({ id: 'root' });
    await expect(service.findVisible('hidden')).rejects.toThrow(NotFoundError);
  });
  it('uses stored English names without changing the URL identity', async () => {
    repository.findAllCategoriesWithTranslations.mockResolvedValueOnce([
      {
        ...base,
        id: 'root',
        parentId: null,
        name: 'Áo thun',
        nameEn: 'Retired value',
        translations: [{ locale: 'en', name: 'T-shirt' }],
        slug: 'ao-thun',
        isVisible: true,
      },
    ]);
    await expect(service.tree()).resolves.toMatchObject([{ category: { id: 'root', name: 'Áo thun', slug: 'ao-thun' }, children: [] }]);
  });
});

/** Fake in-memory cho Port: chỉ ba hàm `lockLeafForAssignment` dùng, ghi lại thứ tự gọi. */
class InMemoryCategoryTree extends CategoryRepository {
  readonly calls: string[] = [];

  constructor(private readonly childCounts: Record<string, number>) {
    super();
  }

  async acquireCategoryTreeWriteLock(): Promise<void> {
    this.calls.push('lock');
  }

  async findCategoryId(id: string): Promise<string | null> {
    this.calls.push('find');
    return id in this.childCounts ? id : null;
  }

  async countChildCategories(id: string): Promise<number> {
    this.calls.push('count');
    return this.childCounts[id] ?? 0;
  }

  private notUsed(): never {
    throw new Error('not used');
  }

  async findCategoryIdBySlug(): Promise<string | null> {
    return this.notUsed();
  }
  async findCategoryParentId(): Promise<string | null> {
    return this.notUsed();
  }
  async findCategoryWithTranslations(): Promise<CategoryWithTranslations | null> {
    return this.notUsed();
  }
  async findAllCategoriesWithTranslations(): Promise<CategoryWithTranslations[]> {
    return this.notUsed();
  }
  async findCategoryPage(): Promise<CategoryWithTranslations[]> {
    return this.notUsed();
  }
  async countCategories(): Promise<number> {
    return this.notUsed();
  }
  async createCategory(): Promise<CategoryWithTranslations> {
    return this.notUsed();
  }
  async updateCategoryContent(): Promise<CategoryWithTranslations | null> {
    return this.notUsed();
  }
  async updateCategoryImage(): Promise<CategoryWithTranslations> {
    return this.notUsed();
  }
  async countProductsInCategory(): Promise<number> {
    return this.notUsed();
  }
  async deleteCategory(): Promise<CategoryDeleteResult> {
    return this.notUsed();
  }
}

describe('CategoryService.lockLeafForAssignment', () => {
  function setup() {
    const repository = new InMemoryCategoryTree({ parent: 1, leaf: 0, 'hidden-leaf': 0 });
    return { repository, service: new CategoryService(repository) };
  }

  it('BR-CAT-32: takes the tree lock before reading, and returns 404 for a missing category', async () => {
    const { repository, service } = setup();
    await expect(service.lockLeafForAssignment('missing')).rejects.toThrow(NotFoundError);
    expect(repository.calls).toEqual(['lock', 'find']);
  });

  it('BR-CAT-32: rejects a category with children with 400', async () => {
    const { repository, service } = setup();
    await expect(service.lockLeafForAssignment('parent')).rejects.toThrow(new InvalidInputError('Product must be assigned to a leaf category'));
    expect(repository.calls).toEqual(['lock', 'find', 'count']);
  });

  it('BR-CAT-32.1: accepts a leaf, including a hidden leaf under a hidden ancestor', async () => {
    const { service } = setup();
    await expect(service.lockLeafForAssignment('leaf')).resolves.toBeUndefined();
    await expect(service.lockLeafForAssignment('hidden-leaf')).resolves.toBeUndefined();
  });
});
