import type { CategoryImageSlot } from '#src/modules/catalog/category/domain/image/category-image-slot.enum.js';
import type {
  CategoryTranslationStatus,
  CategoryWithTranslations,
} from '#src/modules/catalog/category/domain/models/category.model.js';

export interface CategoryCreateInput {
  name: string;
  slug: string;
  description?: string;
  parentId?: string | null;
  sortOrder?: number;
  isVisible?: boolean;
  translations: Array<{
    locale: string;
    name: string | null;
    status: 'MANUAL' | 'PENDING';
    enableGeneration: number;
  }>;
}

export interface CategoryMutableFields {
  name?: string;
  description?: string;
  parentId?: string | null;
  sortOrder?: number;
  isVisible?: boolean;
}

export interface CategoryTranslationContentChange {
  locale: string;
  expectedRevision: number;
  name?: string | null;
  status: CategoryTranslationStatus;
  sourceVersion: number;
}

export interface CategoryContentUpdate {
  id: string;
  expectedSourceVersion: number;
  expectedEnglishRevision: number;
  fields: CategoryMutableFields;
  incrementSourceVersion: boolean;
  translations: CategoryTranslationContentChange[];
}

export type CategoryDeleteResult = 'deleted' | 'restricted';

/** Bảng `categories`: cây, nội dung, ảnh. Gọi trong `TransactionRunner.run()` thì tự tham gia giao dịch. */
export abstract class CategoryRepository {
  /** Khoá advisory theo giao dịch để hai thao tác di chuyển cây không cùng qua kiểm tra vòng lặp; chỉ gọi trong `run()`. */
  abstract acquireCategoryTreeWriteLock(): Promise<void>;
  abstract findCategoryId(id: string): Promise<string | null>;
  abstract findCategoryIdBySlug(slug: string): Promise<string | null>;
  abstract findCategoryParentId(id: string): Promise<string | null>;
  abstract findCategoryWithTranslations(id: string): Promise<CategoryWithTranslations | null>;
  abstract findAllCategoriesWithTranslations(): Promise<CategoryWithTranslations[]>;
  abstract findCategoryPage(skip: number, take: number): Promise<CategoryWithTranslations[]>;
  abstract countCategories(): Promise<number>;
  /** Trùng slug thì ném `CategorySlugConflictError`. */
  abstract createCategory(input: CategoryCreateInput): Promise<CategoryWithTranslations>;
  /** `null` khi `sourceVersion` hoặc revision bản Anh đã đổi (sửa đồng thời). */
  abstract updateCategoryContent(input: CategoryContentUpdate): Promise<CategoryWithTranslations | null>;
  abstract updateCategoryImage(
    id: string,
    slot: CategoryImageSlot,
    storageKey: string | null,
  ): Promise<CategoryWithTranslations>;
  abstract countChildCategories(id: string): Promise<number>;
  abstract countProductsInCategory(id: string): Promise<number>;
  /** `restricted` khi FK RESTRICT chặn xoá (còn con hoặc còn sản phẩm). */
  abstract deleteCategory(id: string): Promise<CategoryDeleteResult>;
}
