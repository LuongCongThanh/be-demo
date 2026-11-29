import { Inject, Injectable } from '@nestjs/common';
import { TransactionHost } from '@nestjs-cls/transactional';
import type { PrismaTransactionHost } from '#src/infrastructure/database/cls-transaction-runner.js';
import {
  CategoryLanguageRepository,
  type EnabledCategoryLanguage,
} from '#src/modules/catalog/category/application/ports/category-language.repository.js';
import type { CategoryLanguage } from '#src/modules/catalog/category/domain/models/category.model.js';
import { assertTransactionActive } from '#src/modules/catalog/category/infrastructure/category-prisma-selects.js';

@Injectable()
export class PrismaCategoryLanguageRepository extends CategoryLanguageRepository {
  constructor(@Inject(TransactionHost) private readonly txHost: PrismaTransactionHost) {
    super();
  }

  async acquireCategoryLanguageWriteLock(): Promise<void> {
    assertTransactionActive(this.txHost, 'acquireCategoryLanguageWriteLock');
    await this.txHost.tx.$queryRaw`SELECT pg_advisory_xact_lock(724061320)::text`;
  }

  findCategoryLanguage(locale: string): Promise<CategoryLanguage | null> {
    return this.txHost.tx.categoryLanguage.findUnique({ where: { locale } });
  }

  findAllCategoryLanguages(enabledOnly: boolean): Promise<CategoryLanguage[]> {
    return this.txHost.tx.categoryLanguage.findMany({
      where: enabledOnly ? { enabled: true } : undefined,
      orderBy: [{ locale: 'asc' }],
    });
  }

  findEnabledCategoryLanguages(): Promise<EnabledCategoryLanguage[]> {
    return this.txHost.tx.categoryLanguage.findMany({
      where: { enabled: true },
      select: { locale: true, generation: true },
    });
  }

  updateCategoryLanguage(locale: string, enabled: boolean, generation: number): Promise<CategoryLanguage> {
    return this.txHost.tx.categoryLanguage.update({
      where: { locale },
      data: { enabled, generation },
    });
  }
}
