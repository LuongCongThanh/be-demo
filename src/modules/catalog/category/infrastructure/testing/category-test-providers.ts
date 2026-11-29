import type { Provider } from '@nestjs/common';
import { TransactionHost } from '@nestjs-cls/transactional';
import {
  fakeTransactionContext,
  type TransactionalPrismaMock,
} from '#src/infrastructure/database/testing/fake-transaction-context.js';
import { TransactionRunner } from '#src/infrastructure/database/transaction-runner.port.js';
import { CategoryLanguageRepository } from '#src/modules/catalog/category/application/ports/category-language.repository.js';
import { CategoryTranslationRepository } from '#src/modules/catalog/category/application/ports/category-translation.repository.js';
import { CategoryRepository } from '#src/modules/catalog/category/application/ports/category.repository.js';
import { PrismaCategoryLanguageRepository } from '#src/modules/catalog/category/infrastructure/prisma-category-language.repository.js';
import { PrismaCategoryTranslationRepository } from '#src/modules/catalog/category/infrastructure/prisma-category-translation.repository.js';
import { PrismaCategoryRepository } from '#src/modules/catalog/category/infrastructure/prisma-category.repository.js';

/** Adapter Prisma thật của Category trên Prisma giả, kèm `TransactionRunner` giả. */
export function categoryRepositoryProviders(prisma: TransactionalPrismaMock): Provider[] {
  const { txHost, transactionRunner } = fakeTransactionContext(prisma);
  return [
    PrismaCategoryRepository,
    PrismaCategoryLanguageRepository,
    PrismaCategoryTranslationRepository,
    { provide: CategoryRepository, useExisting: PrismaCategoryRepository },
    { provide: CategoryLanguageRepository, useExisting: PrismaCategoryLanguageRepository },
    { provide: CategoryTranslationRepository, useExisting: PrismaCategoryTranslationRepository },
    { provide: TransactionHost, useValue: txHost },
    { provide: TransactionRunner, useValue: transactionRunner },
  ];
}
