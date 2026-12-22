import { beforeEach, describe, expect, it, vi } from 'vitest';
import { InvalidInputError, NotFoundError } from '#src/common/errors/business-errors.js';
import { fakeTransactionContext } from '#src/infrastructure/database/testing/fake-transaction-context.js';
import { PrismaProductFabricRepository } from '#src/modules/catalog/product/data/prisma-product-fabric.repository.js';
import { PrismaProductRepository } from '#src/modules/catalog/product/data/prisma-product.repository.js';
import { AdminProductFabricService } from '#src/modules/catalog/product/services/admin-product-fabric.service.js';
import { ProductPublishStateService } from '#src/modules/catalog/product/services/product-publish-state.service.js';
import { InMemoryAuditLog } from '#src/infrastructure/audit/testing/in-memory-audit-log.js';

const ACTOR = '00000000-0000-4000-8000-0000000000ad';

const BESPOKE_ONLY = {
  id: 'p1',
  status: 'ACTIVE',
  readyToWearEnabled: false,
  bespokeEnabled: true,
  bespokePriceFrom: 3_500_000n,
  weightGrams: null,
  garmentType: 'JACKET',
  fit: null,
};

describe('AdminProductFabricService', () => {
  const db = {
    product: { findUnique: vi.fn() },
    productVariant: { count: vi.fn().mockResolvedValue(0) },
    productFabric: { findMany: vi.fn(), deleteMany: vi.fn(), createMany: vi.fn(), count: vi.fn() },
    $queryRaw: vi.fn(),
  };
  let service: AdminProductFabricService;
  let audit: InMemoryAuditLog;
  let inTransaction: <T>(work: () => Promise<T>) => Promise<T>;
  /** Kết quả `$queryRaw` lần lượt: khoá Sản phẩm, rồi khoá các Vải mới thêm. */
  const lockedFabrics = (rows: { id: string; isHidden: boolean }[]) => db.$queryRaw.mockResolvedValueOnce([]).mockResolvedValueOnce(rows);

  beforeEach(() => {
    vi.clearAllMocks();
    db.$queryRaw.mockReset();
    const prisma = { ...db, $transaction: (work: (tx: unknown) => Promise<unknown>) => work(db) };
    const { txHost, transactionRunner } = fakeTransactionContext(prisma);
    const products = new PrismaProductRepository(txHost);
    audit = new InMemoryAuditLog();
    audit.inTransaction = () => txHost.isTransactionActive();
    service = new AdminProductFabricService(
      products,
      new PrismaProductFabricRepository(txHost),
      transactionRunner,
      new ProductPublishStateService(products),
      audit,
    );
    inTransaction = (work) => transactionRunner.run(work);
    db.product.findUnique.mockResolvedValue({ ...BESPOKE_ONLY, status: 'DRAFT' });
    db.productFabric.findMany.mockResolvedValue([]);
    db.productFabric.count.mockResolvedValue(1);
  });

  it('BR-CAT-25.2: replaces the list with visible fabrics and returns the ids [TC-FAB-006]', async () => {
    lockedFabrics([
      { id: 'f1', isHidden: false },
      { id: 'f2', isHidden: false },
    ]);
    db.productFabric.findMany.mockResolvedValueOnce([]).mockResolvedValueOnce([{ fabricId: 'f1' }, { fabricId: 'f2' }]);
    await expect(service.setFabrics('p1', ['f1', 'f2', 'f1'], ACTOR)).resolves.toEqual(['f1', 'f2']);
    expect(db.productFabric.createMany.mock.calls[0][0].data).toEqual([
      { productId: 'p1', fabricId: 'f1' },
      { productId: 'p1', fabricId: 'f2' },
    ]);
  });

  it('BR-CAT-24.3: adding a hidden fabric is 400 and nothing is written [TC-FAB-006]', async () => {
    lockedFabrics([{ id: 'f9', isHidden: true }]);
    await expect(service.setFabrics('p1', ['f9'], ACTOR)).rejects.toThrow(/hidden/);
    expect(db.productFabric.createMany).not.toHaveBeenCalled();
  });

  it('BR-CAT-24.3: a hidden fabric already in the list stays and is not re-checked [TC-FAB-006]', async () => {
    db.productFabric.findMany.mockResolvedValue([{ fabricId: 'f9' }]);
    lockedFabrics([{ id: 'f1', isHidden: false }]);
    await service.setFabrics('p1', ['f9', 'f1'], ACTOR);
    const lockedIds = JSON.stringify(db.$queryRaw.mock.calls[1]);
    expect(lockedIds).toContain('f1');
    expect(lockedIds).not.toContain('f9');
    expect(db.productFabric.deleteMany.mock.calls[0][0].where).toEqual({ productId: 'p1', fabricId: { notIn: ['f9', 'f1'] } });
  });

  it('BR-CAT-25.2: an unknown fabric id is 400; an unknown product is 404 [TC-FAB-006]', async () => {
    lockedFabrics([]);
    await expect(service.setFabrics('p1', ['nope'], ACTOR)).rejects.toThrow(InvalidInputError);
    db.product.findUnique.mockResolvedValue(null);
    db.$queryRaw.mockResolvedValue([]);
    await expect(service.setFabrics('missing', [], ACTOR)).rejects.toThrow(NotFoundError);
  });

  it('BR-CAT-20.5: emptying the list of an ACTIVE bespoke-only product is 400 [TC-FAB-007]', async () => {
    db.product.findUnique.mockResolvedValue(BESPOKE_ONLY);
    db.productFabric.findMany.mockResolvedValue([{ fabricId: 'f1' }]);
    db.productFabric.count.mockResolvedValue(0);
    lockedFabrics([]);
    await expect(service.setFabrics('p1', [], ACTOR)).rejects.toThrow(/visible fabric/);
  });

  it('BR-CAT-20.5: a hide that leaves an ACTIVE bespoke-only product with no visible fabric is 400 [TC-FAB-007]', async () => {
    db.$queryRaw.mockResolvedValueOnce([{ id: 'p1' }]);
    db.product.findUnique.mockResolvedValue(BESPOKE_ONLY);
    db.productFabric.count.mockResolvedValue(0);
    await expect(inTransaction(() => service.assertFabricHideAllowed('f1'))).rejects.toThrow(/p1/);
  });

  it('BR-CAT-20.5: the hide is allowed while ready-to-wear stays valid or another fabric is visible [TC-FAB-007]', async () => {
    db.$queryRaw.mockResolvedValue([{ id: 'p1' }]);
    db.product.findUnique.mockResolvedValueOnce({ ...BESPOKE_ONLY, readyToWearEnabled: true, weightGrams: 300, fit: 'SLIM' });
    db.productVariant.count.mockResolvedValueOnce(1);
    db.productFabric.count.mockResolvedValueOnce(0);
    await expect(inTransaction(() => service.assertFabricHideAllowed('f1'))).resolves.toBeUndefined();

    db.product.findUnique.mockResolvedValueOnce(BESPOKE_ONLY);
    db.productFabric.count.mockResolvedValueOnce(1);
    await expect(inTransaction(() => service.assertFabricHideAllowed('f1'))).resolves.toBeUndefined();
  });

  describe('ADR 0005: replacing the product fabrics is audited on the product (ticket 89)', () => {
    it('records the fabric ids before and after, sorted; the same list again records empty changes (Q12)', async () => {
      lockedFabrics([{ id: 'f2', isHidden: false }]);
      db.productFabric.findMany
        .mockResolvedValueOnce([{ fabricId: 'f1' }])
        .mockResolvedValueOnce([{ fabricId: 'f2' }, { fabricId: 'f1' }])
        .mockResolvedValueOnce([{ fabricId: 'f1' }, { fabricId: 'f2' }])
        .mockResolvedValueOnce([{ fabricId: 'f1' }, { fabricId: 'f2' }]);
      db.$queryRaw.mockResolvedValue([]);

      await service.setFabrics('p1', ['f2', 'f1'], ACTOR);
      await service.setFabrics('p1', ['f1', 'f2'], ACTOR);

      expect(audit.entries.map(({ action, entityType, entityId, before, after }) => ({ action, entityType, entityId, before, after }))).toEqual([
        { action: 'product.fabrics-set', entityType: 'product', entityId: 'p1', before: { fabricIds: ['f1'] }, after: { fabricIds: ['f1', 'f2'] } },
        { action: 'product.fabrics-set', entityType: 'product', entityId: 'p1', before: {}, after: {} },
      ]);
    });

    it('a refused list (unknown fabric 400, missing product 404) records nothing', async () => {
      lockedFabrics([]);
      await expect(service.setFabrics('p1', ['nope'], ACTOR)).rejects.toThrow(InvalidInputError);
      db.product.findUnique.mockResolvedValue(null);
      await expect(service.setFabrics('missing', [], ACTOR)).rejects.toThrow(NotFoundError);
      expect(audit.entries).toEqual([]);
    });
  });
});
