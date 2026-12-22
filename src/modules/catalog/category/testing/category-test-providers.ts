import type { Provider } from '@nestjs/common';
import { TransactionHost } from '@nestjs-cls/transactional';
import { AuditLog } from '#src/infrastructure/audit/audit-log.port.js';
import { InMemoryAuditLog } from '#src/infrastructure/audit/testing/in-memory-audit-log.js';
import { fakeTransactionContext, type TransactionalPrismaMock } from '#src/infrastructure/database/testing/fake-transaction-context.js';
import { TransactionRunner } from '#src/infrastructure/database/transaction-runner.port.js';
import { CategoryLanguageRepository } from '#src/modules/catalog/category/services/contracts/category-language.repository.js';
import { CategoryTranslationRepository } from '#src/modules/catalog/category/services/contracts/category-translation.repository.js';
import { CategoryRepository } from '#src/modules/catalog/category/services/contracts/category.repository.js';
import { PrismaCategoryLanguageRepository } from '#src/modules/catalog/category/data/prisma/prisma-category-language.repository.js';
import { PrismaCategoryTranslationRepository } from '#src/modules/catalog/category/data/prisma/prisma-category-translation.repository.js';
import { PrismaCategoryRepository } from '#src/modules/catalog/category/data/prisma/prisma-category.repository.js';

/**
 * Adapter Prisma thật của Category trên Prisma giả, kèm `TransactionRunner` giả và `AuditLog` giả (chỉ nhận ghi trong
 * giao dịch). Test cần đọc dòng audit thì truyền `audit` của mình vào.
 */
export function categoryRepositoryProviders(prisma: TransactionalPrismaMock, audit = new InMemoryAuditLog()): Provider[] {
  const { txHost, transactionRunner } = fakeTransactionContext(prisma);
  audit.inTransaction = () => txHost.isTransactionActive();
  return [
    { provide: AuditLog, useValue: audit },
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
