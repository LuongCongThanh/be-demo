import { Module } from '@nestjs/common';
import { AuditModule } from '#src/infrastructure/audit/audit.module.js';
import { StorageModule } from '#src/infrastructure/storage/storage.module.js';
import { CategoryLanguageService } from '#src/modules/catalog/category/services/category-language.service.js';
import { CategoryService } from '#src/modules/catalog/category/services/category.service.js';
import { CategoryTranslationService } from '#src/modules/catalog/category/services/category-translation.service.js';
import { CategoryLanguageRepository } from '#src/modules/catalog/category/services/contracts/category-language.repository.js';
import { CategoryTranslationJobRepository } from '#src/modules/catalog/category/services/contracts/category-translation-job.repository.js';
import { CategoryTranslationRepository } from '#src/modules/catalog/category/services/contracts/category-translation.repository.js';
import { CategoryTranslator } from '#src/modules/catalog/category/services/contracts/category-translator.port.js';
import { CategoryRepository } from '#src/modules/catalog/category/services/contracts/category.repository.js';
import { CategoryTranslationClient } from '#src/modules/catalog/category/data/translation/category-translation.client.js';
import { PrismaCategoryLanguageRepository } from '#src/modules/catalog/category/data/prisma/prisma-category-language.repository.js';
import { PrismaCategoryTranslationJobRepository } from '#src/modules/catalog/category/data/prisma/prisma-category-translation-job.repository.js';
import { PrismaCategoryTranslationRepository } from '#src/modules/catalog/category/data/prisma/prisma-category-translation.repository.js';
import { PrismaCategoryRepository } from '#src/modules/catalog/category/data/prisma/prisma-category.repository.js';

/**
 * Port → adapter của Category, dùng chung cho AdminCategoryModule và StorefrontCategoryModule.
 * `CategoryService` là lớp công khai duy nhất feature khác (product) được gọi.
 */
@Module({
  imports: [StorageModule, AuditModule],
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
  exports: [
    StorageModule,
    AuditModule,
    CategoryRepository,
    CategoryLanguageRepository,
    CategoryTranslationRepository,
    CategoryLanguageService,
    CategoryService,
  ],
})
export class CategoryCoreModule {}
