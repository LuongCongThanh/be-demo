import { Injectable } from '@nestjs/common';
import { InvalidInputError } from '#src/common/errors/business-errors.js';
import { TransactionRunner } from '#src/infrastructure/database/transaction-runner.port.js';
import { CategoryLanguageRepository } from '#src/modules/catalog/category/application/ports/category-language.repository.js';
import { CategoryTranslationRepository } from '#src/modules/catalog/category/application/ports/category-translation.repository.js';
import { isCategoryLocale } from '#src/modules/catalog/category/domain/localization/category-locale.js';

@Injectable()
export class CategoryLanguageService {
  constructor(
    private readonly repository: CategoryLanguageRepository,
    private readonly translations: CategoryTranslationRepository,
    private readonly transactionRunner: TransactionRunner,
  ) {}

  async findAll(enabledOnly = false) {
    return this.repository.findAllCategoryLanguages(enabledOnly);
  }

  async setEnabled(locale: string, enabled: boolean) {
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
      if (enabled === current.enabled) return current;

      const generation = current.generation + 1;
      const language = await this.repository.updateCategoryLanguage(locale, enabled, generation);
      if (!enabled) {
        await this.translations.updateCategoryTranslationGeneration(locale, generation);
      } else {
        const categories = await this.translations.findCategorySourceVersions();
        await Promise.all(
          categories.map(async (category) => {
            const existing = await this.translations.findCategoryTranslation(category.id, locale);
            if (existing?.status === 'MANUAL' || existing?.status === 'REVIEW') {
              await this.translations.updateEditorialCategoryTranslation(
                category.id,
                locale,
                category.sourceVersion,
                generation,
              );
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
      }
      return language;
    });
  }

  async assertEnabled(locale: string | undefined) {
    const resolved = locale ?? 'vi';
    if (!isCategoryLocale(resolved)) throw new InvalidInputError(`Unsupported category locale "${resolved}"`);
    const language = await this.repository.findCategoryLanguage(resolved);
    if (!language?.enabled) throw new InvalidInputError(`Category locale "${resolved}" is not enabled`);
    return resolved;
  }
}
