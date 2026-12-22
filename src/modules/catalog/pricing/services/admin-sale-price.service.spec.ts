import { ConflictError, InvalidInputError } from '#src/common/errors/business-errors.js';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fakeTransactionContext } from '#src/infrastructure/database/testing/fake-transaction-context.js';
import { PrismaSalePriceRepository } from '#src/modules/catalog/pricing/data/prisma-sale-price.repository.js';
import { AdminSalePriceService } from '#src/modules/catalog/pricing/services/admin-sale-price.service.js';
import { InMemoryAuditLog } from '#src/infrastructure/audit/testing/in-memory-audit-log.js';

const ACTOR = '00000000-0000-4000-8000-0000000000ad';

describe('AdminSalePriceService.end', () => {
  const activeSale = {
    id: 'sale-1',
    variantId: 'variant-1',
    price: 80_000n,
    startsAt: new Date('2026-11-22T00:00:00.000Z'),
    endsAt: new Date('2026-11-23T00:00:00.000Z'),
    createdById: 'user-1',
    createdAt: new Date('2026-11-22T00:00:00.000Z'),
    updatedAt: new Date('2026-11-22T00:00:00.000Z'),
  };
  const tx = {
    $queryRaw: vi.fn().mockResolvedValue([{ id: 'variant-1' }]),
    salePrice: { findUnique: vi.fn(), update: vi.fn() },
  };
  const prismaMock = {
    salePrice: { findUnique: vi.fn() },
    $transaction: vi.fn(),
  };
  const { txHost, transactionRunner } = fakeTransactionContext(prismaMock);
  const audit = new InMemoryAuditLog();
  audit.inTransaction = () => txHost.isTransactionActive();
  const service = new AdminSalePriceService(new PrismaSalePriceRepository(txHost), transactionRunner, audit);

  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-11-22T12:00:00.000Z'));
    vi.clearAllMocks();
    prismaMock.salePrice.findUnique.mockResolvedValue({
      ...activeSale,
      variant: { price: 100_000n },
    });
    prismaMock.$transaction.mockImplementation(async (callback: (transaction: typeof tx) => Promise<unknown>) => callback(tx));
    tx.salePrice.findUnique.mockResolvedValue(activeSale);
    tx.salePrice.update.mockImplementation(async ({ data }) => ({ ...activeSale, ...data }));
  });

  afterEach(() => vi.useRealTimers());

  it('locks the variant and rechecks the sale before ending it', async () => {
    await expect(service.end('sale-1', ACTOR)).resolves.toMatchObject({ status: 'ENDED', price: 80_000 });

    expect(tx.$queryRaw).toHaveBeenCalledOnce();
    expect(tx.salePrice.update).toHaveBeenCalledWith(expect.objectContaining({ where: { id: 'sale-1' }, data: { endsAt: expect.any(Date) } }));
    expect(tx.$queryRaw.mock.invocationCallOrder[0]).toBeLessThan(tx.salePrice.findUnique.mock.invocationCallOrder[0]);
  });

  it('rejects if another transaction ended the sale while this request waited for the variant lock', async () => {
    tx.salePrice.findUnique.mockResolvedValue({ ...activeSale, endsAt: new Date('2026-11-22T11:00:00.000Z') });

    await expect(service.end('sale-1', ACTOR)).rejects.toThrow(ConflictError);
    expect(tx.salePrice.update).not.toHaveBeenCalled();
  });
});

describe('AdminSalePriceService audit (ADR 0005, ticket 89)', () => {
  const NOW = new Date('2026-11-22T12:00:00.000Z');
  const upcoming = {
    id: 'sale-2',
    variantId: 'v1',
    price: 70_000n,
    startsAt: new Date('2026-11-25T00:00:00.000Z'),
    endsAt: new Date('2026-11-30T00:00:00.000Z'),
    createdById: ACTOR,
    createdAt: NOW,
    updatedAt: NOW,
  };
  const prisma = {
    $queryRaw: vi.fn(),
    product: { findUnique: vi.fn() },
    productVariant: { findMany: vi.fn(), findUniqueOrThrow: vi.fn() },
    salePrice: { findUnique: vi.fn(), findMany: vi.fn(), create: vi.fn(), update: vi.fn(), delete: vi.fn() },
    $transaction: vi.fn(),
  };
  const { txHost, transactionRunner } = fakeTransactionContext(prisma);
  let audit: InMemoryAuditLog;
  let service: AdminSalePriceService;

  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(NOW);
    vi.clearAllMocks();
    prisma.$transaction.mockImplementation(async (work: (tx: unknown) => Promise<unknown>) => work(prisma));
    prisma.$queryRaw.mockResolvedValue([]);
    prisma.product.findUnique.mockResolvedValue({ id: 'p1' });
    prisma.productVariant.findMany.mockResolvedValue([
      { id: 'v1', sku: 'SKU-1', price: 100_000n, status: 'ACTIVE' },
      { id: 'v2', sku: 'SKU-2', price: 200_000n, status: 'ACTIVE' },
    ]);
    prisma.productVariant.findUniqueOrThrow.mockResolvedValue({ price: 100_000n });
    prisma.salePrice.findMany.mockResolvedValue([]);
    prisma.salePrice.findUnique.mockResolvedValue(upcoming);
    prisma.salePrice.create.mockImplementation(async ({ data }) => ({ ...upcoming, id: `sale-${data.variantId}`, ...data }));
    prisma.salePrice.update.mockImplementation(async ({ data }) => ({ ...upcoming, ...data }));
    audit = new InMemoryAuditLog();
    audit.inTransaction = () => txHost.isTransactionActive();
    service = new AdminSalePriceService(new PrismaSalePriceRepository(txHost), transactionRunner, audit);
  });

  afterEach(() => vi.useRealTimers());

  it('create records one row per sale price created, with the period and price', async () => {
    await service.create('p1', { variantIds: ['v1', 'v2'], percentOff: 10, startsAt: upcoming.startsAt, endsAt: upcoming.endsAt }, ACTOR);

    expect(audit.entries).toEqual([
      {
        actorUserId: ACTOR,
        action: 'sale-price.create',
        entityType: 'sale-price',
        entityId: 'sale-v1',
        after: { variantId: 'v1', price: 90_000, startsAt: '2026-11-25T00:00:00.000Z', endsAt: '2026-11-30T00:00:00.000Z' },
      },
      expect.objectContaining({
        action: 'sale-price.create',
        entityId: 'sale-v2',
        after: expect.objectContaining({ variantId: 'v2', price: 180_000 }),
      }),
    ]);
  });

  it('update records the changed price; delete records the sale price before', async () => {
    await service.update('sale-2', { price: 60_000 }, ACTOR);
    await service.remove('sale-2', ACTOR);

    expect(audit.entries.map(({ action, entityId, before, after }) => ({ action, entityId, before, after }))).toEqual([
      { action: 'sale-price.update', entityId: 'sale-2', before: { price: 70_000 }, after: { price: 60_000 } },
      {
        action: 'sale-price.delete',
        entityId: 'sale-2',
        before: { variantId: 'v1', price: 70_000, startsAt: '2026-11-25T00:00:00.000Z', endsAt: '2026-11-30T00:00:00.000Z' },
        after: undefined,
      },
    ]);
  });

  it('ending an active sale price records the new end', async () => {
    prisma.salePrice.findUnique.mockResolvedValue({ ...upcoming, startsAt: new Date('2026-11-21T00:00:00.000Z') });

    await service.end('sale-2', ACTOR);

    expect(audit.entries).toEqual([
      expect.objectContaining({
        action: 'sale-price.end',
        entityId: 'sale-2',
        before: { endsAt: '2026-11-30T00:00:00.000Z' },
        after: { endsAt: NOW.toISOString() },
      }),
    ]);
  });

  it('an overlapping period (409), a sale price at or above the price (400) and a delete of a started one (409) record nothing', async () => {
    prisma.productVariant.findMany.mockResolvedValueOnce([{ id: 'v1', sku: 'SKU-1', price: 100_000n, status: 'ACTIVE' }]);
    prisma.salePrice.findMany.mockResolvedValueOnce([{ variant: { sku: 'SKU-1' } }]);
    await expect(service.create('p1', { variantIds: ['v1'], price: 50_000, endsAt: upcoming.endsAt }, ACTOR)).rejects.toThrow(ConflictError);
    await expect(service.update('sale-2', { price: 100_000 }, ACTOR)).rejects.toThrow(InvalidInputError);
    prisma.salePrice.findUnique.mockResolvedValue({ ...upcoming, startsAt: new Date('2026-11-21T00:00:00.000Z') });
    await expect(service.remove('sale-2', ACTOR)).rejects.toThrow(ConflictError);

    expect(audit.entries).toEqual([]);
  });
});
