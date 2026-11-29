import { AsyncLocalStorage } from 'node:async_hooks';
import type { PrismaTransactionHost } from '#src/infrastructure/database/cls-transaction-runner.js';
import type { TransactionRunner } from '#src/infrastructure/database/transaction-runner.port.js';

/** Prisma giả cho unit test: chỉ cần `$transaction(callback)` gọi callback với client giao dịch. */
export interface TransactionalPrismaMock {
  $transaction: (...args: never[]) => unknown;
}

/**
 * Thay `@nestjs-cls/transactional` trong unit test của adapter Prisma: `run()` gọi `prisma.$transaction(cb)`
 * của mock, còn adapter đọc client giao dịch hiện tại qua `txHost.tx` (ngoài giao dịch là chính mock).
 * `run()` lồng nhau nhập vào giao dịch ngoài như adapter thật.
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
