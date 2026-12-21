import { describe, expect, it, vi } from 'vitest';
import { fakeTransactionContext, type TransactionalPrismaMock } from '#src/infrastructure/database/testing/fake-transaction-context.js';
import { PrismaPurchasableVariantRepository } from '#src/modules/catalog/data/prisma-purchasable-variant.repository.js';

const variant = (id: string, weightGrams: number | null) => ({
  id,
  sku: `SKU-${id}`,
  price: 100_000n,
  product: { name: 'Suit', weightGrams },
  size: { name: 'M' },
  color: { name: 'Black' },
});

function setup(rows: ReturnType<typeof variant>[]) {
  const prisma = {
    productVariant: { findMany: vi.fn().mockResolvedValue(rows) },
    salePrice: { findMany: vi.fn().mockResolvedValue([]) },
    $transaction: vi.fn(),
  };
  const { txHost } = fakeTransactionContext(prisma as unknown as TransactionalPrismaMock);
  return { prisma, repository: new PrismaPurchasableVariantRepository(txHost) };
}

describe('PrismaPurchasableVariantRepository — product without weight (BR-CAT-06)', () => {
  it('BR-CAT-01, BR-CAT-06, BR-CAT-07: asks only for ACTIVE variants of ACTIVE products that sell ready-to-wear and have a weight [TC-CART-005]', async () => {
    const { prisma, repository } = setup([]);

    await repository.findPurchasable(['v1'], new Date(), { lockForUpdate: false });

    expect(prisma.productVariant.findMany.mock.calls[0][0].where).toEqual({
      id: { in: ['v1'] },
      status: 'ACTIVE',
      product: { status: 'ACTIVE', readyToWearEnabled: true, weightGrams: { not: null } },
    });
  });

  it('BR-CAT-06: a variant whose product has no weight is not purchasable even if the query returned it', async () => {
    const { repository } = setup([variant('v1', null), variant('v2', 300)]);

    const purchasable = await repository.findPurchasable(['v1', 'v2'], new Date(), { lockForUpdate: false });

    expect(purchasable.map((v) => v.id)).toEqual(['v2']);
    expect(purchasable[0].weightGrams).toBe(300);
  });
});
