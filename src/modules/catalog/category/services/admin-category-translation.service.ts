import { Injectable } from '@nestjs/common';
import { ConflictError, InvalidInputError, NotFoundError } from '#src/common/errors/business-errors.js';
import { auditChanges } from '#src/common/utils/audit-changes.util.js';
import { AuditLog } from '#src/infrastructure/audit/audit-log.port.js';
import { TransactionRunner } from '#src/infrastructure/database/transaction-runner.port.js';
import { CategoryLanguageRepository } from '#src/modules/catalog/category/services/contracts/category-language.repository.js';
import {
  CategoryTranslationRepository,
  type CategoryTranslationListItem,
} from '#src/modules/catalog/category/services/contracts/category-translation.repository.js';
import { CATEGORY_AUDIT_ENTITY } from '#src/modules/catalog/category/models/category-audit.js';
import { isCategoryLocale } from '#src/modules/catalog/category/models/category-locale.js';
import type { CategoryWithTranslations } from '#src/modules/catalog/category/models/category.model.js';

/** Bản dịch đổi thành gì: sửa tay (`name`, `null` = về dịch máy) hoặc thử dịch lại (`PENDING`). */
type LocaleChange = { kind: 'edit'; name: string | null } | { kind: 'retry' };

const TRANSLATION_AUDIT_FIELDS = ['name', 'status'] as const;

@Injectable()
export class AdminCategoryTranslationService {
  constructor(
    private readonly repository: CategoryTranslationRepository,
    private readonly languages: CategoryLanguageRepository,
    private readonly transactionRunner: TransactionRunner,
    private readonly audit: AuditLog,
  ) {}

  async retryTranslation(id: string, actorUserId: string): Promise<CategoryWithTranslations> {
    return this.transactionRunner.run(async () => {
      const category = await this.repository.retryEnglishTranslation(id);
      await this.audit.record({
        actorUserId,
        action: 'category.translation-retry',
        entityType: CATEGORY_AUDIT_ENTITY,
        entityId: id,
        after: { locale: 'en', status: category.translationStatus },
      });
      return category;
    });
  }

  async listTranslations(id: string) {
    return this.transactionRunner.run(async () => {
      await this.lockCategoryForTranslationEdit(id);
      return this.repository.listCategoryTranslations(id);
    });
  }

  updateTranslation(id: string, locale: string, name: string | null, actorUserId: string): Promise<CategoryTranslationListItem> {
    return this.writeLocale(id, locale, { kind: 'edit', name }, actorUserId);
  }

  retryLocaleTranslation(id: string, locale: string, actorUserId: string): Promise<CategoryTranslationListItem> {
    return this.writeLocale(id, locale, { kind: 'retry' }, actorUserId);
  }

  private async writeLocale(id: string, locale: string, change: LocaleChange, actorUserId: string): Promise<CategoryTranslationListItem> {
    this.assertEditableLocale(locale);
    const status = change.kind === 'edit' && change.name !== null ? 'MANUAL' : 'PENDING';
    return this.transactionRunner.run(async () => {
      const { sourceVersion, generation } = await this.lockTranslationTarget(id, locale);
      const existing = await this.repository.findCategoryTranslationRevision(id, locale);
      const previous = existing ? await this.repository.findCategoryTranslationResponse(id, locale) : { name: null, status: null };
      if (existing) {
        const updated = await this.repository.updateCategoryTranslationIfCurrent({
          categoryId: id,
          locale,
          revision: existing.revision,
          sourceVersion,
          enableGeneration: generation,
          ...(change.kind === 'edit' && { name: change.name }),
          status,
        });
        if (!updated) {
          throw new ConflictError('Category translation changed concurrently — reload and retry');
        }
      } else {
        const name = change.kind === 'edit' ? change.name : null;
        await this.repository.createCategoryTranslation({ categoryId: id, locale, name, status, sourceVersion, enableGeneration: generation });
      }
      const translation = await this.repository.findCategoryTranslationResponse(id, locale);
      const changes = auditChanges<{ name: string | null; status: string | null }>(previous, translation, TRANSLATION_AUDIT_FIELDS);
      await this.audit.record({
        actorUserId,
        action: change.kind === 'edit' ? 'category.translation-update' : 'category.translation-retry',
        entityType: CATEGORY_AUDIT_ENTITY,
        entityId: id,
        before: { locale, ...changes.before },
        after: { locale, ...changes.after },
      });
      return translation;
    });
  }

  private assertEditableLocale(locale: string): void {
    if (!isCategoryLocale(locale) || locale === 'vi') {
      throw new InvalidInputError(`Invalid category translation locale "${locale}"`);
    }
  }

  private async lockTranslationTarget(id: string, locale: string): Promise<{ sourceVersion: number; generation: number }> {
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
