import { AsyncLocalStorage } from 'node:async_hooks';
import type { Provider } from '@nestjs/common';
import { TransactionHost } from '@nestjs-cls/transactional';
import type { PrismaTransactionHost } from '#src/infrastructure/database/cls-transaction-runner.js';
import { TransactionRunner } from '#src/infrastructure/database/transaction-runner.port.js';
import { CategoryLanguageRepository } from '#src/modules/catalog/category/application/ports/category-language.repository.js';
import { CategoryTranslationRepository } from '#src/modules/catalog/category/application/ports/category-translation.repository.js';
import { CategoryRepository } from '#src/modules/catalog/category/application/ports/category.repository.js';
import { PrismaCategoryLanguageRepository } from '#src/modules/catalog/category/infrastructure/prisma-category-language.repository.js';
import { PrismaCategoryTranslationRepository } from '#src/modules/catalog/category/infrastructure/prisma-category-translation.repository.js';
import { PrismaCategoryRepository } from '#src/modules/catalog/category/infrastructure/prisma-category.repository.js';

/** Prisma giả cho unit test: chỉ cần `$transaction(callback)` gọi callback với client giao dịch. */
interface TransactionalPrismaMock {
  $transaction: (...args: never[]) => unknown;
}

/**
 * Thay `@nestjs-cls/transactional` trong unit test: `run()` gọi `prisma.$transaction(cb)` của mock,
 * còn adapter đọc client giao dịch hiện tại qua `txHost.tx` (ngoài giao dịch là chính mock).
 */
export function fakeTransactionContext(prisma: TransactionalPrismaMock) {
  const active = new AsyncLocalStorage<unknown>();
  const begin = prisma.$transaction as unknown as (callback: (tx: unknown) => Promise<unknown>) => Promise<unknown>;
  const txHost = {
    get tx() {
      return active.getStore() ?? prisma;
    },
    isTransactionActive: () => active.getStore() !== undefined,
  } as unknown as PrismaTransactionHost;
  const transactionRunner: TransactionRunner = {
    run: <T>(work: () => Promise<T>) =>
      active.getStore() !== undefined ? work() : (begin((tx) => active.run(tx, work)) as Promise<T>),
  };
  return { txHost, transactionRunner };
}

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
