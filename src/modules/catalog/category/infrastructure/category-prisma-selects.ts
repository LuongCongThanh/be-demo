import type { CategoryTranslationStatus as PrismaTranslationStatus } from '#src/generated/prisma/enums.js';
import type { PrismaTransactionHost } from '#src/infrastructure/database/cls-transaction-runner.js';
import type { CategoryTranslationStatus } from '#src/modules/catalog/category/domain/models/category.model.js';

export const categoryTranslations = { translations: true } as const;

/** Khoá theo giao dịch (advisory, `FOR UPDATE`) mất tác dụng ngoài giao dịch: đó là lỗi lập trình. */
export function assertTransactionActive(txHost: PrismaTransactionHost, method: string): void {
  if (!txHost.isTransactionActive()) {
    throw new Error(`${method} requires an active transaction: call it inside TransactionRunner.run()`);
  }
}

type SameValues<A, B> = [A] extends [B] ? ([B] extends [A] ? true : false) : false;
/** Lỗi biên dịch khi enum Prisma `CategoryTranslationStatus` và const trong domain (dùng cho Swagger) lệch nhau. */
export const translationStatusMatchesPrisma: SameValues<PrismaTranslationStatus, CategoryTranslationStatus> = true;
