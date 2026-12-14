import { Module } from '@nestjs/common';
import { StorageModule } from '#src/infrastructure/storage/storage.module.js';
import { CategoryLanguageService } from '#src/modules/catalog/category/application/category-language.service.js';
import { CategoryService } from '#src/modules/catalog/category/application/category.service.js';
import { CategoryTranslationService } from '#src/modules/catalog/category/application/category-translation.service.js';
import { CategoryLanguageRepository } from '#src/modules/catalog/category/application/ports/category-language.repository.js';
import { CategoryTranslationJobRepository } from '#src/modules/catalog/category/application/ports/category-translation-job.repository.js';
import { CategoryTranslationRepository } from '#src/modules/catalog/category/application/ports/category-translation.repository.js';
import { CategoryTranslator } from '#src/modules/catalog/category/application/ports/category-translator.port.js';
import { CategoryRepository } from '#src/modules/catalog/category/application/ports/category.repository.js';
import { CategoryTranslationClient } from '#src/modules/catalog/category/infrastructure/category-translation.client.js';
import { PrismaCategoryLanguageRepository } from '#src/modules/catalog/category/infrastructure/prisma-category-language.repository.js';
import { PrismaCategoryTranslationJobRepository } from '#src/modules/catalog/category/infrastructure/prisma-category-translation-job.repository.js';
import { PrismaCategoryTranslationRepository } from '#src/modules/catalog/category/infrastructure/prisma-category-translation.repository.js';
import { PrismaCategoryRepository } from '#src/modules/catalog/category/infrastructure/prisma-category.repository.js';

/**
 * Port → adapter của Category, dùng chung cho AdminCategoryModule và StorefrontCategoryModule.
 * `CategoryService` là lớp công khai duy nhất feature khác (product) được gọi.
 */
@Module({
  imports: [StorageModule],
  providers: [
    CategoryService,
    CategoryLanguageService,
    CategoryTranslationService,
    PrismaCategoryRepository,
    PrismaCategoryLanguageRepository,
    PrismaCategoryTranslationRepository,
    PrismaCategoryTranslationJobRepository,
    CategoryTranslationClient,
    { provide: CategoryRepository, useExisting: PrismaCategoryRepository },
    { provide: CategoryLanguageRepository, useExisting: PrismaCategoryLanguageRepository },
    { provide: CategoryTranslationRepository, useExisting: PrismaCategoryTranslationRepository },
    { provide: CategoryTranslationJobRepository, useExisting: PrismaCategoryTranslationJobRepository },
    { provide: CategoryTranslator, useExisting: CategoryTranslationClient },
  ],
  exports: [StorageModule, CategoryRepository, CategoryLanguageRepository, CategoryTranslationRepository, CategoryLanguageService, CategoryService],
})
export class CategoryCoreModule {}
