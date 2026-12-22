import { Injectable } from '@nestjs/common';
import { InvalidInputError } from '#src/common/errors/business-errors.js';
import { auditChanges } from '#src/common/utils/audit-changes.util.js';
import { AuditLog } from '#src/infrastructure/audit/audit-log.port.js';
import { TransactionRunner } from '#src/infrastructure/database/transaction-runner.port.js';
import { CATEGORY_LANGUAGE_AUDIT_ENTITY } from '#src/modules/catalog/category/models/category-audit.js';
import { CategoryLanguageRepository } from '#src/modules/catalog/category/services/contracts/category-language.repository.js';
import { CategoryTranslationRepository } from '#src/modules/catalog/category/services/contracts/category-translation.repository.js';
import { isCategoryLocale } from '#src/modules/catalog/category/models/category-locale.js';

@Injectable()
export class CategoryLanguageService {
  constructor(
    private readonly repository: CategoryLanguageRepository,
    private readonly translations: CategoryTranslationRepository,
    private readonly transactionRunner: TransactionRunner,
    private readonly audit: AuditLog,
  ) {}

  async findAll(enabledOnly = false) {
    return this.repository.findAllCategoryLanguages(enabledOnly);
  }

  async setEnabled(locale: string, enabled: boolean, actorUserId: string) {
    if (!isCategoryLocale(locale)) {
      throw new InvalidInputError(`Unsupported category locale "${locale}"`);
    }
    if (locale === 'vi') {
      if (!enabled) throw new InvalidInputError('The Vietnamese source locale cannot be disabled');
      enabled = true;
    }

    return this.transactionRunner.run(async () => {
      await this.repository.acquireCategoryLanguageWriteLock();
      const current = await this.repository.findCategoryLanguage(locale);
      if (!current) throw new InvalidInputError(`Category locale "${locale}" is not configured`);
      const language = enabled === current.enabled ? current : await this.toggle(locale, enabled, current.generation + 1);
      // `entity_id` = locale: khoá của `category_languages` không phải uuid (ticket 89, phương án A).
      await this.audit.record({
        actorUserId,
        action: 'category-language.update',
        entityType: CATEGORY_LANGUAGE_AUDIT_ENTITY,
        entityId: locale,
        ...auditChanges(current, language, ['enabled']),
      });
      return language;
    });
  }

  /** Bật/tắt và kéo các bản dịch theo `generation` mới (tắt: đánh dấu thế hệ; bật: tạo hoặc giữ bản dịch). */
  private async toggle(locale: string, enabled: boolean, generation: number) {
    const language = await this.repository.updateCategoryLanguage(locale, enabled, generation);
    if (!enabled) {
      await this.translations.updateCategoryTranslationGeneration(locale, generation);
      return language;
    }
    const categories = await this.translations.findCategorySourceVersions();
    await Promise.all(
      categories.map(async (category) => {
        const existing = await this.translations.findCategoryTranslation(category.id, locale);
        if (existing?.status === 'MANUAL' || existing?.status === 'REVIEW') {
          await this.translations.updateEditorialCategoryTranslation(category.id, locale, category.sourceVersion, generation);
          return;
        }
        return this.translations.upsertPendingCategoryTranslation({
          categoryId: category.id,
          locale,
          name: existing?.name ?? null,
          sourceVersion: category.sourceVersion,
          enableGeneration: generation,
        });
      }),
    );
    return language;
  }

  async assertEnabled(locale: string | undefined) {
    const resolved = locale ?? 'vi';
    if (!isCategoryLocale(resolved)) throw new InvalidInputError(`Unsupported category locale "${resolved}"`);
    const language = await this.repository.findCategoryLanguage(resolved);
    if (!language?.enabled) throw new InvalidInputError(`Category locale "${resolved}" is not enabled`);
    return resolved;
  }
}
