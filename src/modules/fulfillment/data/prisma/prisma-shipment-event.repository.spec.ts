import { describe, expect, it, vi } from 'vitest';
import { fakeTransactionContext, type TransactionalPrismaMock } from '#src/infrastructure/database/testing/fake-transaction-context.js';
import { PrismaShipmentEventRepository } from '#src/modules/fulfillment/data/prisma/prisma-shipment-event.repository.js';

function setup(inserted: number) {
  const prisma = { shipmentEvent: { createMany: vi.fn().mockResolvedValue({ count: inserted }) }, $transaction: vi.fn() };
  const { txHost } = fakeTransactionContext(prisma as unknown as TransactionalPrismaMock);
  return { prisma, repository: new PrismaShipmentEventRepository(txHost) };
}

const EVENT = {
  shipmentId: 'shipment-1',
  source: 'WEBHOOK' as const,
  dedupKey: 'delivered@2026-12-24T03:15:00.000Z',
  ghnStatus: 'delivered',
  occurredAt: new Date('2026-12-24T03:15:00.000Z'),
  rawPayload: { OrderCode: 'GHN1', Status: 'delivered' },
  appliedAt: null,
  nextAttemptAt: new Date('2026-12-24T03:15:01.000Z'),
};

describe('PrismaShipmentEventRepository.add', () => {
  it('Mục 4.2: a new event is inserted and reported as stored', async () => {
    const { prisma, repository } = setup(1);

    await expect(repository.add(EVENT)).resolves.toBe(true);

    expect(prisma.shipmentEvent.createMany).toHaveBeenCalledWith({ data: [EVENT], skipDuplicates: true });
  });

  it('Mục 4.2: an event already stored under the same shipment and dedup key is skipped, not an error', async () => {
    const { repository } = setup(0);

    await expect(repository.add(EVENT)).resolves.toBe(false);
  });
});
