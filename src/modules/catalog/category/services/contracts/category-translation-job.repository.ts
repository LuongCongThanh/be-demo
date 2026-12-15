import type { EnabledCategoryLanguage } from '#src/modules/catalog/category/services/contracts/category-language.repository.js';

export interface CategoryTranslationJob {
  categoryId: string;
  locale: string;
  name: string;
  sourceVersion: number;
  revision: number;
  enableGeneration: number;
}

/** Hàng đợi bền của worker dịch: mỗi dòng `PENDING` là một việc, nhận bằng lease. */
export abstract class CategoryTranslationJobRepository {
  abstract findEnabledLocales(): Promise<EnabledCategoryLanguage[]>;
  abstract findPendingTranslations(locales: string[], at: Date, limit: number): Promise<CategoryTranslationJob[]>;
  abstract claimTranslation(job: CategoryTranslationJob, now: Date, leaseUntil: Date): Promise<boolean>;
  abstract markTranslationFailed(job: CategoryTranslationJob, leaseUntil: Date): Promise<boolean>;
  abstract completeTranslation(job: CategoryTranslationJob, leaseUntil: Date, name: string): Promise<boolean>;
}
