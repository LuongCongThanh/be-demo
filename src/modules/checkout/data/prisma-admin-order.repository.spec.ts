import { describe, expect, it, vi } from 'vitest';
import { fakeTransactionContext, type TransactionalPrismaMock } from '#src/infrastructure/database/testing/fake-transaction-context.js';
import { PrismaAdminOrderRepository } from '#src/modules/checkout/data/prisma-admin-order.repository.js';

describe('PrismaAdminOrderRepository', () => {
  it('BR-ORD-11: the returned-to-sender status is a literal of the query, which the partial index needs [TC-SOPS-004]', async () => {
    const queryRaw = vi.fn().mockResolvedValue([{ count: 2 }]);
    const { txHost } = fakeTransactionContext({ $queryRaw: queryRaw, $transaction: vi.fn() } as unknown as TransactionalPrismaMock);

    await expect(new PrismaAdminOrderRepository(txHost).countOtherReturnedToSender('0999', 'order-1')).resolves.toBe(2);

    const [sql, ...values] = queryRaw.mock.calls[0] as [TemplateStringsArray, ...string[]];
    expect(sql.join('?')).toContain("status = 'RETURNED_TO_SENDER'");
    expect(values).toEqual(['0999', 'order-1']);
  });
});
