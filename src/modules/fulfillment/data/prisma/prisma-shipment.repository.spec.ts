import { describe, expect, it, vi } from 'vitest';
import { fakeTransactionContext, type TransactionalPrismaMock } from '#src/infrastructure/database/testing/fake-transaction-context.js';
import { PrismaShipmentRepository } from '#src/modules/fulfillment/data/prisma/prisma-shipment.repository.js';

function setup({ inserted, reused }: { inserted: number; reused: number }) {
  const prisma = {
    shipment: {
      createMany: vi.fn().mockResolvedValue({ count: inserted }),
      updateMany: vi.fn().mockResolvedValue({ count: reused }),
    },
    $transaction: vi.fn(),
  };
  const { txHost } = fakeTransactionContext(prisma as unknown as TransactionalPrismaMock);
  return { prisma, repository: new PrismaShipmentRepository(txHost) };
}

const START = { orderId: 'order-1', codAmount: 700_000n, handedOverById: 'staff-1' };

describe('PrismaShipmentRepository.startCreation', () => {
  it('BR-SHP-05: the first hand-over inserts a creating shipment and skips a duplicate order instead of failing', async () => {
    const { prisma, repository } = setup({ inserted: 1, reused: 0 });

    await expect(repository.startCreation(START)).resolves.toBe(true);

    expect(prisma.shipment.createMany).toHaveBeenCalledWith({
      data: [{ orderId: 'order-1', codAmount: 700_000n, handedOverById: 'staff-1', status: 'CREATING' }],
      skipDuplicates: true,
    });
    expect(prisma.shipment.updateMany).not.toHaveBeenCalled();
  });

  it('BR-SHP-05: a later hand-over reuses the row only while it is creation_failed', async () => {
    const { prisma, repository } = setup({ inserted: 0, reused: 1 });

    await expect(repository.startCreation(START)).resolves.toBe(true);

    expect(prisma.shipment.updateMany).toHaveBeenCalledWith({
      where: { orderId: 'order-1', status: 'CREATION_FAILED' },
      data: { status: 'CREATING', codAmount: 700_000n, handedOverById: 'staff-1', lastError: null },
    });
  });

  it('BR-SHP-05: an order whose shipment is in any other status is refused', async () => {
    const { repository } = setup({ inserted: 0, reused: 0 });

    await expect(repository.startCreation(START)).resolves.toBe(false);
  });
});
