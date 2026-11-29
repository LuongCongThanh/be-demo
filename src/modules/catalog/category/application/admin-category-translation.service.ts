import { Injectable } from '@nestjs/common';
import { ConflictError, InvalidInputError, NotFoundError } from '#src/common/errors/business-errors.js';
import { TransactionRunner } from '#src/infrastructure/database/transaction-runner.port.js';
import { CategoryLanguageRepository } from '#src/modules/catalog/category/application/ports/category-language.repository.js';
import { CategoryTranslationRepository } from '#src/modules/catalog/category/application/ports/category-translation.repository.js';
import { isCategoryLocale } from '#src/modules/catalog/category/domain/localization/category-locale.js';

@Injectable()
export class AdminCategoryTranslationService {
  constructor(
    private readonly repository: CategoryTranslationRepository,
    private readonly languages: CategoryLanguageRepository,
    private readonly transactionRunner: TransactionRunner,
  ) {}

  async retryTranslation(id: string) {
    return this.repository.retryEnglishTranslation(id);
  }

  async listTranslations(id: string) {
    return this.transactionRunner.run(async () => {
      await this.lockCategoryForTranslationEdit(id);
      return this.repository.listCategoryTranslations(id);
    });
  }

  async updateTranslation(id: string, locale: string, name: string | null) {
    this.assertEditableLocale(locale);
    return this.transactionRunner.run(async () => {
      const { sourceVersion, generation } = await this.lockTranslationTarget(id, locale);
      const existing = await this.repository.findCategoryTranslationRevision(id, locale);
      if (existing) {
        const updated = await this.repository.updateCategoryTranslationIfCurrent({
          categoryId: id,
          locale,
          revision: existing.revision,
          sourceVersion,
          enableGeneration: generation,
          name,
          status: name === null ? 'PENDING' : 'MANUAL',
        });
        if (!updated) {
          throw new ConflictError('Category translation changed concurrently — reload and retry');
        }
      } else {
        await this.repository.createCategoryTranslation({
          categoryId: id,
          locale,
          name,
          status: name === null ? 'PENDING' : 'MANUAL',
          sourceVersion,
          enableGeneration: generation,
        });
      }
      return this.repository.findCategoryTranslationResponse(id, locale);
    });
  }

  async retryLocaleTranslation(id: string, locale: string) {
    this.assertEditableLocale(locale);
    return this.transactionRunner.run(async () => {
      const { sourceVersion, generation } = await this.lockTranslationTarget(id, locale);
      const existing = await this.repository.findCategoryTranslationRevision(id, locale);
      if (existing) {
        const updated = await this.repository.updateCategoryTranslationIfCurrent({
          categoryId: id,
          locale,
          revision: existing.revision,
          sourceVersion,
          enableGeneration: generation,
          status: 'PENDING',
        });
        if (!updated) {
          throw new ConflictError('Category translation changed concurrently — reload and retry');
        }
      } else {
        await this.repository.createCategoryTranslation({
          categoryId: id,
          locale,
          name: null,
          sourceVersion,
          enableGeneration: generation,
          status: 'PENDING',
        });
      }
      return this.repository.findCategoryTranslationResponse(id, locale);
    });
  }

  private assertEditableLocale(locale: string): void {
    if (!isCategoryLocale(locale) || locale === 'vi') {
      throw new InvalidInputError(`Invalid category translation locale "${locale}"`);
    }
  }

  private async lockTranslationTarget(
    id: string,
    locale: string,
  ): Promise<{ sourceVersion: number; generation: number }> {
    await this.languages.acquireCategoryLanguageWriteLock();
    const sourceVersion = await this.lockCategoryForTranslationEdit(id);
    const language = await this.languages.findCategoryLanguage(locale);
    if (!language?.enabled) {
      throw new InvalidInputError(`Category locale "${locale}" is not enabled`);
    }
    return { sourceVersion, generation: language.generation };
  }

  private async lockCategoryForTranslationEdit(id: string): Promise<number> {
    const sourceVersion = await this.repository.lockCategoryForTranslationEdit(id);
    if (sourceVersion === null) {
      throw new NotFoundError(`Category #${id} not found`);
    }
    return sourceVersion;
  }
}
