import { describe, expect, it, vi } from 'vitest';
import { fakeTransactionContext, type TransactionalPrismaMock } from '#src/infrastructure/database/testing/fake-transaction-context.js';
import { PrismaOrderFlagRepository } from '#src/modules/checkout/data/prisma-order-flag.repository.js';

function setup(openCount = 0, wardCodes: string[] = []) {
  const prisma = {
    orderFlag: {
      create: vi.fn().mockResolvedValue({}),
      count: vi.fn().mockResolvedValue(openCount),
      findMany: vi.fn().mockResolvedValue(wardCodes.map((shippingWardCode) => ({ order: { shippingWardCode } }))),
    },
    $transaction: vi.fn(),
  };
  const { txHost } = fakeTransactionContext(prisma as unknown as TransactionalPrismaMock);
  return { prisma, repository: new PrismaOrderFlagRepository(txHost) };
}

describe('PrismaOrderFlagRepository', () => {
  it('BR-SHP-05: stores the flag type with its details as JSON', async () => {
    const { prisma, repository } = setup();

    await repository.add({ orderId: 'order-1', type: 'SHIPMENT_CREATION_FAILED', details: { error: 'PHONE_INVALID: sai số' } });

    expect(prisma.orderFlag.create).toHaveBeenCalledWith({
      data: { orderId: 'order-1', type: 'SHIPMENT_CREATION_FAILED', details: { error: 'PHONE_INVALID: sai số' } },
    });
  });

  it('Mục 4.5: only an unresolved flag of the same type counts as open', async () => {
    const { prisma, repository } = setup(1);

    await expect(repository.hasOpen('order-1', 'SHIPMENT_EXCEPTION')).resolves.toBe(true);
    expect(prisma.orderFlag.count).toHaveBeenCalledWith({ where: { orderId: 'order-1', type: 'SHIPMENT_EXCEPTION', resolvedAt: null } });
  });

  it('US-1004: counts each order once per ward, only for open flags with the reason', async () => {
    const { prisma, repository } = setup(0, ['26740', '26743', '26740']);

    await expect(repository.countOpenByWard('ghn_ward_unmapped')).resolves.toEqual(
      new Map([
        ['26740', 2],
        ['26743', 1],
      ]),
    );
    expect(prisma.orderFlag.findMany).toHaveBeenCalledWith({
      where: { type: 'SHIPMENT_CREATION_FAILED', resolvedAt: null, details: { path: ['reason'], equals: 'ghn_ward_unmapped' } },
      distinct: ['orderId'],
      select: { order: { select: { shippingWardCode: true } } },
    });
  });
});
