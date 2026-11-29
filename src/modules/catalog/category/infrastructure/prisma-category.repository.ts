import { Inject, Injectable } from '@nestjs/common';
import { TransactionHost } from '@nestjs-cls/transactional';
import { Prisma } from '#src/generated/prisma/client.js';
import type { PrismaTransactionHost } from '#src/infrastructure/database/cls-transaction-runner.js';
import { getUniqueConstraintTarget } from '#src/infrastructure/database/prisma-error.util.js';
import {
  CategoryRepository,
  type CategoryContentUpdate,
  type CategoryCreateInput,
  type CategoryDeleteResult,
} from '#src/modules/catalog/category/application/ports/category.repository.js';
import { CategorySlugConflictError } from '#src/modules/catalog/category/domain/errors/category-errors.js';
import type { CategoryImageSlot } from '#src/modules/catalog/category/domain/image/category-image-slot.enum.js';
import type { CategoryWithTranslations } from '#src/modules/catalog/category/domain/models/category.model.js';
import {
  assertTransactionActive,
  categoryTranslations,
} from '#src/modules/catalog/category/infrastructure/category-prisma-selects.js';

@Injectable()
export class PrismaCategoryRepository extends CategoryRepository {
  constructor(@Inject(TransactionHost) private readonly txHost: PrismaTransactionHost) {
    super();
  }

  async acquireCategoryTreeWriteLock(): Promise<void> {
    assertTransactionActive(this.txHost, 'acquireCategoryTreeWriteLock');
    await this.txHost.tx.$queryRaw`SELECT pg_advisory_xact_lock(724061319)::text`;
  }

  async findCategoryId(id: string): Promise<string | null> {
    const category = await this.txHost.tx.category.findUnique({ where: { id }, select: { id: true } });
    return category?.id ?? null;
  }

  async findCategoryIdBySlug(slug: string): Promise<string | null> {
    const category = await this.txHost.tx.category.findUnique({ where: { slug }, select: { id: true } });
    return category?.id ?? null;
  }

  async findCategoryParentId(id: string): Promise<string | null> {
    const category = await this.txHost.tx.category.findUnique({ where: { id }, select: { parentId: true } });
    return category?.parentId ?? null;
  }

  findCategoryWithTranslations(id: string): Promise<CategoryWithTranslations | null> {
    return this.txHost.tx.category.findUnique({ where: { id }, include: categoryTranslations });
  }

  findAllCategoriesWithTranslations(): Promise<CategoryWithTranslations[]> {
    return this.txHost.tx.category.findMany({ include: categoryTranslations });
  }

  findCategoryPage(skip: number, take: number): Promise<CategoryWithTranslations[]> {
    return this.txHost.tx.category.findMany({
      skip,
      take,
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      include: categoryTranslations,
    });
  }

  countCategories(): Promise<number> {
    return this.txHost.tx.category.count();
  }

  async createCategory(input: CategoryCreateInput): Promise<CategoryWithTranslations> {
    try {
      const { translations, ...fields } = input;
      return await this.txHost.tx.category.create({
        data: {
          ...fields,
          translations: {
            create: translations.length === 1 ? translations[0] : translations,
          },
        },
        include: categoryTranslations,
      });
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2002' &&
        getUniqueConstraintTarget(error)?.includes('slug')
      ) {
        throw new CategorySlugConflictError();
      }
      throw error;
    }
  }

  async updateCategoryContent(input: CategoryContentUpdate): Promise<CategoryWithTranslations | null> {
    const data: Prisma.CategoryUncheckedUpdateInput = { ...input.fields };
    if (input.incrementSourceVersion) data.sourceVersion = { increment: 1 };
    if (input.translations.length > 0) {
      data.translations = {
        update: input.translations.map((translation) => ({
          where: {
            categoryId_locale: { categoryId: input.id, locale: translation.locale },
            revision: translation.expectedRevision,
          },
          data: {
            ...(translation.name === undefined ? {} : { name: translation.name }),
            status: translation.status,
            sourceVersion: translation.sourceVersion,
            revision: { increment: 1 },
            leaseUntil: null,
          },
        })),
      };
    }

    try {
      return await this.txHost.tx.category.update({
        where: {
          id: input.id,
          sourceVersion: input.expectedSourceVersion,
          translations: { some: { locale: 'en', revision: input.expectedEnglishRevision } },
        },
        data,
        include: categoryTranslations,
      });
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2025') return null;
      throw error;
    }
  }

  updateCategoryImage(
    id: string,
    slot: CategoryImageSlot,
    storageKey: string | null,
  ): Promise<CategoryWithTranslations> {
    const data = slot === 'thumbnail' ? { thumbnailStorageKey: storageKey } : { bannerStorageKey: storageKey };
    return this.txHost.tx.category.update({ where: { id }, data, include: categoryTranslations });
  }

  countChildCategories(id: string): Promise<number> {
    return this.txHost.tx.category.count({ where: { parentId: id } });
  }

  countProductsInCategory(id: string): Promise<number> {
    return this.txHost.tx.product.count({ where: { categoryId: id } });
  }

  async deleteCategory(id: string): Promise<CategoryDeleteResult> {
    try {
      await this.txHost.tx.category.delete({ where: { id } });
      return 'deleted';
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2003') return 'restricted';
      throw error;
    }
  }
}
