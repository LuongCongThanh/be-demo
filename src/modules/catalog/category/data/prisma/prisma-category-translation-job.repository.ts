import { Inject, Injectable } from '@nestjs/common';
import { TransactionHost } from '@nestjs-cls/transactional';
import type { PrismaTransactionHost } from '#src/infrastructure/database/cls-transaction-runner.js';
import type { EnabledCategoryLanguage } from '#src/modules/catalog/category/services/contracts/category-language.repository.js';
import {
  CategoryTranslationJobRepository,
  type CategoryTranslationJob,
} from '#src/modules/catalog/category/services/contracts/category-translation-job.repository.js';

/** Worker chạy ngoài request HTTP: không có ngữ cảnh CLS nên `txHost.tx` là PrismaService thường. */
@Injectable()
export class PrismaCategoryTranslationJobRepository extends CategoryTranslationJobRepository {
  constructor(@Inject(TransactionHost) private readonly txHost: PrismaTransactionHost) {
    super();
  }

  findEnabledLocales(): Promise<EnabledCategoryLanguage[]> {
    return this.txHost.tx.categoryLanguage.findMany({
      where: { enabled: true },
      select: { locale: true, generation: true },
    });
  }

  async findPendingTranslations(locales: string[], at: Date, limit: number): Promise<CategoryTranslationJob[]> {
    const translations = await this.txHost.tx.categoryTranslation.findMany({
      where: {
        locale: { in: locales },
        status: 'PENDING',
        OR: [{ leaseUntil: null }, { leaseUntil: { lte: at } }],
      },
      include: { category: { select: { name: true } } },
      orderBy: [{ createdAt: 'asc' }, { categoryId: 'asc' }],
      take: limit,
    });
    return translations.map((translation) => ({
      categoryId: translation.categoryId,
      locale: translation.locale,
      name: translation.category.name,
      sourceVersion: translation.sourceVersion,
      revision: translation.revision,
      enableGeneration: translation.enableGeneration,
    }));
  }

  async claimTranslation(job: CategoryTranslationJob, now: Date, leaseUntil: Date): Promise<boolean> {
    const result = await this.txHost.tx.categoryTranslation.updateMany({
      where: {
        ...translationJobWhere(job),
        OR: [{ leaseUntil: null }, { leaseUntil: { lte: now } }],
      },
      data: { leaseUntil },
    });
    return result.count === 1;
  }

  async markTranslationFailed(job: CategoryTranslationJob, leaseUntil: Date): Promise<boolean> {
    const result = await this.txHost.tx.categoryTranslation.updateMany({
      where: { ...translationJobWhere(job), leaseUntil },
      data: { status: 'FAILED', leaseUntil: null },
    });
    return result.count === 1;
  }

  async completeTranslation(job: CategoryTranslationJob, leaseUntil: Date, name: string): Promise<boolean> {
    const result = await this.txHost.tx.categoryTranslation.updateMany({
      where: { ...translationJobWhere(job), leaseUntil },
      data: { name, status: 'TRANSLATED', leaseUntil: null },
    });
    return result.count === 1;
  }
}

function translationJobWhere(job: CategoryTranslationJob) {
  return {
    categoryId: job.categoryId,
    locale: job.locale,
    sourceVersion: job.sourceVersion,
    category: { sourceVersion: job.sourceVersion },
    revision: job.revision,
    enableGeneration: job.enableGeneration,
    status: 'PENDING' as const,
  };
}
