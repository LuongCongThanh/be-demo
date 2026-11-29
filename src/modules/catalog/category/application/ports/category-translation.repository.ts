import type {
  CategoryTranslation,
  CategoryTranslationStatus,
  CategoryWithTranslations,
} from '#src/modules/catalog/category/domain/models/category.model.js';

export interface CategoryTranslationListItem {
  locale: string;
  name: string | null;
  status: CategoryTranslationStatus;
  updatedAt: Date;
}

export interface CategoryTranslationRevision {
  revision: number;
  sourceVersion: number;
  enableGeneration: number;
}

export interface CategoryTranslationUpdate {
  categoryId: string;
  locale: string;
  revision: number;
  sourceVersion: number;
  enableGeneration: number;
  name?: string | null;
  status: CategoryTranslationStatus;
}

export interface CategoryTranslationWrite {
  categoryId: string;
  locale: string;
  name: string | null;
  status: 'PENDING' | 'MANUAL';
  sourceVersion: number;
  enableGeneration: number;
}

export interface CategorySourceVersion {
  id: string;
  sourceVersion: number;
}

export interface PendingCategoryTranslation {
  categoryId: string;
  locale: string;
  name: string | null;
  sourceVersion: number;
  enableGeneration: number;
}

/** Bảng `category_translations` (và khoá dòng Danh mục khi sửa bản dịch). Tự tham gia giao dịch đang mở. */
export abstract class CategoryTranslationRepository {
  abstract retryEnglishTranslation(id: string): Promise<CategoryWithTranslations>;
  /** `SELECT ... FOR UPDATE` dòng Danh mục, trả `sourceVersion`; `null` khi không có. Chỉ gọi trong `run()`. */
  abstract lockCategoryForTranslationEdit(id: string): Promise<number | null>;
  abstract listCategoryTranslations(id: string): Promise<CategoryTranslationListItem[]>;
  abstract findCategoryTranslation(categoryId: string, locale: string): Promise<CategoryTranslation | null>;
  abstract findCategoryTranslationRevision(
    categoryId: string,
    locale: string,
  ): Promise<CategoryTranslationRevision | null>;
  /** `false` khi revision/sourceVersion/generation đã đổi. */
  abstract updateCategoryTranslationIfCurrent(input: CategoryTranslationUpdate): Promise<boolean>;
  abstract createCategoryTranslation(input: CategoryTranslationWrite): Promise<void>;
  abstract findCategoryTranslationResponse(categoryId: string, locale: string): Promise<CategoryTranslationListItem>;
  abstract updateCategoryTranslationGeneration(locale: string, generation: number): Promise<void>;
  abstract findCategorySourceVersions(): Promise<CategorySourceVersion[]>;
  abstract updateEditorialCategoryTranslation(
    categoryId: string,
    locale: string,
    sourceVersion: number,
    enableGeneration: number,
  ): Promise<void>;
  abstract upsertPendingCategoryTranslation(input: PendingCategoryTranslation): Promise<void>;
}
