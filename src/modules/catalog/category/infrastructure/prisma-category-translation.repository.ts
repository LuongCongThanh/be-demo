import { Inject, Injectable } from '@nestjs/common';
import { TransactionHost } from '@nestjs-cls/transactional';
import type { Prisma } from '#src/generated/prisma/client.js';
import type { PrismaTransactionHost } from '#src/infrastructure/database/cls-transaction-runner.js';
import {
  CategoryTranslationRepository,
  type CategorySourceVersion,
  type CategoryTranslationListItem,
  type CategoryTranslationRevision,
  type CategoryTranslationUpdate,
  type CategoryTranslationWrite,
  type PendingCategoryTranslation,
} from '#src/modules/catalog/category/application/ports/category-translation.repository.js';
import type {
  CategoryTranslation,
  CategoryWithTranslations,
} from '#src/modules/catalog/category/domain/models/category.model.js';
import {
  assertTransactionActive,
  categoryTranslations,
} from '#src/modules/catalog/category/infrastructure/category-prisma-selects.js';

const categoryTranslationResponseSelect = {
  locale: true,
  name: true,
  status: true,
  updatedAt: true,
} satisfies Prisma.CategoryTranslationSelect;

@Injectable()
export class PrismaCategoryTranslationRepository extends CategoryTranslationRepository {
  constructor(@Inject(TransactionHost) private readonly txHost: PrismaTransactionHost) {
    super();
  }

  retryEnglishTranslation(id: string): Promise<CategoryWithTranslations> {
    return this.txHost.tx.category.update({
      where: { id },
      data: {
        translations: {
          update: {
            where: { categoryId_locale: { categoryId: id, locale: 'en' } },
            data: { status: 'PENDING', revision: { increment: 1 }, leaseUntil: null },
          },
        },
      },
      include: categoryTranslations,
    });
  }

  async lockCategoryForTranslationEdit(id: string): Promise<number | null> {
    assertTransactionActive(this.txHost, 'lockCategoryForTranslationEdit');
    const rows = await this.txHost.tx.$queryRaw<{ sourceVersion: number }[]>`
      SELECT source_version AS "sourceVersion"
      FROM categories
      WHERE id = ${id}::uuid
      FOR UPDATE
    `;
    return rows[0]?.sourceVersion ?? null;
  }

  listCategoryTranslations(id: string): Promise<CategoryTranslationListItem[]> {
    return this.txHost.tx.categoryTranslation.findMany({
      where: { categoryId: id },
      orderBy: [{ locale: 'asc' }],
      select: categoryTranslationResponseSelect,
    });
  }

  findCategoryTranslation(categoryId: string, locale: string): Promise<CategoryTranslation | null> {
    return this.txHost.tx.categoryTranslation.findUnique({ where: { categoryId_locale: { categoryId, locale } } });
  }

  findCategoryTranslationRevision(categoryId: string, locale: string): Promise<CategoryTranslationRevision | null> {
    return this.txHost.tx.categoryTranslation.findUnique({
      where: { categoryId_locale: { categoryId, locale } },
      select: { revision: true, sourceVersion: true, enableGeneration: true },
    });
  }

  async updateCategoryTranslationIfCurrent(input: CategoryTranslationUpdate): Promise<boolean> {
    const result = await this.txHost.tx.categoryTranslation.updateMany({
      where: {
        categoryId: input.categoryId,
        locale: input.locale,
        revision: input.revision,
        sourceVersion: input.sourceVersion,
        enableGeneration: input.enableGeneration,
      },
      data: {
        ...(input.name === undefined ? {} : { name: input.name }),
        status: input.status,
        sourceVersion: input.sourceVersion,
        revision: { increment: 1 },
        enableGeneration: input.enableGeneration,
        leaseUntil: null,
      },
    });
    return result.count === 1;
  }

  async createCategoryTranslation(input: CategoryTranslationWrite): Promise<void> {
    await this.txHost.tx.categoryTranslation.create({ data: input });
  }

  findCategoryTranslationResponse(categoryId: string, locale: string): Promise<CategoryTranslationListItem> {
    return this.txHost.tx.categoryTranslation.findUniqueOrThrow({
      where: { categoryId_locale: { categoryId, locale } },
      select: categoryTranslationResponseSelect,
    });
  }

  async updateCategoryTranslationGeneration(locale: string, generation: number): Promise<void> {
    await this.txHost.tx.categoryTranslation.updateMany({
      where: { locale },
      data: { enableGeneration: generation, leaseUntil: null },
    });
  }

  findCategorySourceVersions(): Promise<CategorySourceVersion[]> {
    return this.txHost.tx.category.findMany({ select: { id: true, sourceVersion: true } });
  }

  async updateEditorialCategoryTranslation(
    categoryId: string,
    locale: string,
    sourceVersion: number,
    enableGeneration: number,
  ): Promise<void> {
    await this.txHost.tx.categoryTranslation.update({
      where: { categoryId_locale: { categoryId, locale } },
      data: { sourceVersion, enableGeneration, leaseUntil: null },
    });
  }

  async upsertPendingCategoryTranslation(input: PendingCategoryTranslation): Promise<void> {
    await this.txHost.tx.categoryTranslation.upsert({
      where: { categoryId_locale: { categoryId: input.categoryId, locale: input.locale } },
      update: {
        name: input.name,
        status: 'PENDING',
        revision: { increment: 1 },
        sourceVersion: input.sourceVersion,
        enableGeneration: input.enableGeneration,
        leaseUntil: null,
      },
      create: {
        categoryId: input.categoryId,
        locale: input.locale,
        name: input.name,
        status: 'PENDING',
        sourceVersion: input.sourceVersion,
        enableGeneration: input.enableGeneration,
      },
    });
  }
}
