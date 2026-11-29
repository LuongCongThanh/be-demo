import type { CategoryLanguage } from '#src/modules/catalog/category/domain/models/category.model.js';

export interface EnabledCategoryLanguage {
  locale: string;
  generation: number;
}

/** Bảng `category_languages`. Gọi trong `TransactionRunner.run()` thì tự tham gia giao dịch. */
export abstract class CategoryLanguageRepository {
  /** Khoá advisory theo giao dịch cho mọi thao tác đổi tập ngôn ngữ hoặc dòng bản dịch; chỉ gọi trong `run()`. */
  abstract acquireCategoryLanguageWriteLock(): Promise<void>;
  abstract findCategoryLanguage(locale: string): Promise<CategoryLanguage | null>;
  abstract findAllCategoryLanguages(enabledOnly: boolean): Promise<CategoryLanguage[]>;
  abstract findEnabledCategoryLanguages(): Promise<EnabledCategoryLanguage[]>;
  abstract updateCategoryLanguage(locale: string, enabled: boolean, generation: number): Promise<CategoryLanguage>;
}
