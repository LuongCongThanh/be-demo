/**
 * BR-CAT-30: nhóm cửa hàng thực bán, một cấp, theo thứ tự hiển thị. Chỉ thêm nhóm khi chủ dự án xác nhận.
 * Slug bằng `toSlug(name)` của app (kiểm trong seed-categories.spec.ts), nên Admin tạo trùng tên nhận 409.
 */
export const DEFAULT_CATEGORIES = [
  { name: 'Bộ vest', slug: 'bo-vest' },
  { name: 'Áo', slug: 'ao' },
  { name: 'Quần', slug: 'quan' },
  { name: 'Giày', slug: 'giay' },
  { name: 'Phụ kiện', slug: 'phu-kien' },
] as const;

export type DefaultCategorySlug = (typeof DEFAULT_CATEGORIES)[number]['slug'];

const SORT_STEP = 10;

type CategoryRef = { id: string; sourceVersion: number };

export type CategorySeedDatabase = {
  category: {
    upsert(args: {
      where: { slug: string };
      update: Record<string, never>;
      create: { name: string; slug: string; sortOrder: number };
    }): Promise<CategoryRef>;
  };
  categoryTranslation: {
    upsert(args: {
      where: { categoryId_locale: { categoryId: string; locale: 'en' } };
      update: Record<string, never>;
      create: { categoryId: string; locale: 'en'; sourceVersion: number };
    }): Promise<unknown>;
  };
};

/**
 * Tạo cây Danh mục mặc định (BR-CAT-30), upsert theo slug: chạy lại không tạo trùng, Danh mục đã có cùng slug
 * (kể cả do Admin tạo) giữ nguyên. Trả slug → id để seed gắn Sản phẩm mẫu.
 */
export async function ensureDefaultCategories(database: CategorySeedDatabase): Promise<Map<DefaultCategorySlug, string>> {
  const ids = new Map<DefaultCategorySlug, string>();
  for (const [index, { name, slug }] of DEFAULT_CATEGORIES.entries()) {
    const category = await database.category.upsert({
      where: { slug },
      update: {},
      create: { name, slug, sortOrder: index * SORT_STEP },
    });
    await database.categoryTranslation.upsert({
      where: { categoryId_locale: { categoryId: category.id, locale: 'en' } },
      update: {},
      create: { categoryId: category.id, locale: 'en', sourceVersion: category.sourceVersion },
    });
    ids.set(slug, category.id);
  }
  return ids;
}
