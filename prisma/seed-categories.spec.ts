import { describe, expect, it } from 'vitest';
import { toSlug } from '../src/common/utils/slug.util.js';
import { DEFAULT_CATEGORIES, ensureDefaultCategories, type CategorySeedDatabase } from './seed-categories.js';

type CategoryRow = { id: string; name: string; slug: string; parentId: string | null; sortOrder: number; sourceVersion: number };
type CreateArgs = { name: string; slug: string; sortOrder?: number };

function fakeDatabase(existing: CategoryRow[] = []) {
  const categories = new Map(existing.map((row) => [row.slug, { ...row }]));
  const translations = new Set<string>();
  let nextId = existing.length;
  const database: CategorySeedDatabase = {
    category: {
      async upsert({ where, update, create }: { where: { slug: string }; update: object; create: CreateArgs }) {
        const found = categories.get(where.slug);
        if (found) {
          // Như Prisma: hàng đã có nhận đúng các trường của `update`.
          Object.assign(found, update);
          return found;
        }
        const row: CategoryRow = {
          id: `c${++nextId}`,
          name: create.name,
          slug: create.slug,
          parentId: null,
          sortOrder: create.sortOrder ?? 0,
          sourceVersion: 0,
        };
        categories.set(row.slug, row);
        return row;
      },
    },
    categoryTranslation: {
      async upsert({ where }: { where: { categoryId_locale: { categoryId: string; locale: string } } }) {
        translations.add(`${where.categoryId_locale.categoryId}:${where.categoryId_locale.locale}`);
        return {};
      },
    },
  };
  return { database, categories, translations };
}

const rowsOf = (categories: Map<string, CategoryRow>) =>
  [...categories.values()]
    .sort((a, b) => a.sortOrder - b.sortOrder)
    .map(({ name, slug, parentId, sortOrder }) => ({ name, slug, parentId, sortOrder }));

const FIVE_GROUPS = [
  { name: 'Bộ vest', slug: 'bo-vest', parentId: null, sortOrder: 0 },
  { name: 'Áo', slug: 'ao', parentId: null, sortOrder: 10 },
  { name: 'Quần', slug: 'quan', parentId: null, sortOrder: 20 },
  { name: 'Giày', slug: 'giay', parentId: null, sortOrder: 30 },
  { name: 'Phụ kiện', slug: 'phu-kien', parentId: null, sortOrder: 40 },
];

describe('default category tree seed', () => {
  it('BR-CAT-30: an empty database gets exactly the five groups as root categories, in order [TC-CATSEED-001]', async () => {
    const { database, categories, translations } = fakeDatabase();

    const ids = await ensureDefaultCategories(database);

    expect(rowsOf(categories)).toEqual(FIVE_GROUPS);
    expect([...ids.keys()]).toEqual(['bo-vest', 'ao', 'quan', 'giay', 'phu-kien']);
    expect(translations.size).toBe(5);
  });

  it('BR-CAT-30: seeding twice leaves the same five categories [TC-CATSEED-002]', async () => {
    const { database, categories } = fakeDatabase();

    const first = await ensureDefaultCategories(database);
    const second = await ensureDefaultCategories(database);

    expect(rowsOf(categories)).toEqual(FIVE_GROUPS);
    expect(second).toEqual(first);
  });

  it('BR-CAT-30: a category the Admin already created with a default slug keeps its name, parent and order [TC-CATSEED-003]', async () => {
    const adminCategory: CategoryRow = { id: 'admin-1', name: 'ÁO', slug: 'ao', parentId: 'parent-9', sortOrder: 99, sourceVersion: 3 };
    const { database, categories } = fakeDatabase([adminCategory]);

    const ids = await ensureDefaultCategories(database);

    expect(categories.get('ao')).toEqual(adminCategory);
    expect(ids.get('ao')).toBe('admin-1');
    expect(categories.size).toBe(5);
  });

  it('BR-CAT-30: each default slug is the slug the Admin API derives from the name [TC-CATSEED-004]', () => {
    for (const { name, slug } of DEFAULT_CATEGORIES) expect(toSlug(name)).toBe(slug);
  });
});
