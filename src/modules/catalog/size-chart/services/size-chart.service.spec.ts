import { beforeEach, describe, expect, it, vi } from 'vitest';
import { InvalidInputError, NotFoundError } from '#src/common/errors/business-errors.js';
import { fakeTransactionContext } from '#src/infrastructure/database/testing/fake-transaction-context.js';
import type { ProductOptionService } from '#src/modules/catalog/product-option/services/product-option.service.js';
import type { ProductService } from '#src/modules/catalog/product/services/product.service.js';
import { PrismaSizeChartRepository } from '#src/modules/catalog/size-chart/data/prisma-size-chart.repository.js';
import { SizeChartService } from '#src/modules/catalog/size-chart/services/size-chart.service.js';
import { InMemoryAuditLog } from '#src/infrastructure/audit/testing/in-memory-audit-log.js';

const ACTOR = '00000000-0000-4000-8000-0000000000ad';

const SIZE_M = { id: 'size-m', code: 'M', name: 'Size M', sortOrder: 20, isHidden: false };
const SIZE_S = { id: 'size-s', code: 'S', name: 'Size S', sortOrder: 10, isHidden: true };
const SIZE_L = { id: 'size-l', code: 'L', name: 'Size L', sortOrder: 30, isHidden: false };
const KEY = { garmentType: 'WAISTCOAT', gender: 'MEN' } as const;
const cell = (sizeId: string, measurement: string, valueMm: number) => ({ sizeId, measurement, valueMm });

describe('SizeChartService (BR-CAT-23)', () => {
  const prisma = {
    sizeChartValue: { findMany: vi.fn(), deleteMany: vi.fn(), createMany: vi.fn() },
    $transaction: vi.fn(),
  };
  const sizes = [SIZE_S, SIZE_M, SIZE_L];
  const options = {
    listSizes: vi.fn(async (includeHidden: boolean) => sizes.filter((s) => includeHidden || !s.isHidden)),
    findSize: vi.fn(async (id: string) => sizes.find((s) => s.id === id) ?? null),
  };
  const products = { findOne: vi.fn() };
  let service: SizeChartService;
  let audit: InMemoryAuditLog;

  beforeEach(() => {
    vi.clearAllMocks();
    prisma.$transaction.mockImplementation((work: (tx: unknown) => Promise<unknown>) => work(prisma));
    prisma.sizeChartValue.findMany.mockResolvedValue([
      cell(SIZE_M.id, 'CHEST', 965),
      cell(SIZE_M.id, 'WAIST', 820),
      cell(SIZE_S.id, 'CHEST', 920),
      cell(SIZE_S.id, 'WAIST', 780),
    ]);
    const { txHost, transactionRunner } = fakeTransactionContext(prisma);
    audit = new InMemoryAuditLog();
    audit.inTransaction = () => txHost.isTransactionActive();
    service = new SizeChartService(
      new PrismaSizeChartRepository(txHost),
      options as unknown as ProductOptionService,
      products as unknown as ProductService,
      transactionRunner,
      audit,
    );
  });

  it('BR-CAT-23: reads a chart in cm, rows in size order, hidden sizes keep their row [TC-SIZECHART-004]', async () => {
    const chart = await service.getChart('WAISTCOAT', 'MEN');

    expect(prisma.sizeChartValue.findMany.mock.calls[0][0].where).toEqual(KEY);
    expect(chart).toEqual({
      ...KEY,
      columns: ['CHEST', 'WAIST'],
      rows: [
        { sizeId: SIZE_S.id, code: 'S', name: 'Size S', isHidden: true, values: { CHEST: 92, WAIST: 78 } },
        { sizeId: SIZE_M.id, code: 'M', name: 'Size M', isHidden: false, values: { CHEST: 96.5, WAIST: 82 } },
      ],
    });
  });

  it('BR-CAT-23: a chart with no rows is returned empty [TC-SIZECHART-001]', async () => {
    prisma.sizeChartValue.findMany.mockResolvedValue([]);
    await expect(service.getChart('SHIRT', 'WOMEN')).resolves.toMatchObject({ columns: ['NECK', 'CHEST', 'WAIST', 'SLEEVE_LENGTH'], rows: [] });
  });

  it('BR-CAT-23: replaces one size row in mm inside a transaction [TC-SIZECHART-001]', async () => {
    await service.upsertRow('WAISTCOAT', 'MEN', SIZE_L.id, { CHEST: 100.5, WAIST: 88 }, ACTOR);

    expect(prisma.$transaction).toHaveBeenCalledTimes(1);
    expect(prisma.sizeChartValue.deleteMany).toHaveBeenCalledWith({ where: { ...KEY, sizeId: SIZE_L.id } });
    expect(prisma.sizeChartValue.createMany).toHaveBeenCalledWith({
      data: [
        { ...KEY, sizeId: SIZE_L.id, measurement: 'CHEST', valueMm: 1005 },
        { ...KEY, sizeId: SIZE_L.id, measurement: 'WAIST', valueMm: 880 },
      ],
    });
  });

  it('BR-CAT-23: a hidden size row can still be edited [TC-SIZECHART-004]', async () => {
    await service.upsertRow('WAISTCOAT', 'MEN', SIZE_S.id, { CHEST: 93, WAIST: 79 }, ACTOR);
    expect(prisma.sizeChartValue.createMany).toHaveBeenCalledTimes(1);
  });

  it('BR-CAT-23: an unknown size or an invalid value writes nothing [TC-SIZECHART-003]', async () => {
    await expect(service.upsertRow('WAISTCOAT', 'MEN', 'missing', { CHEST: 93, WAIST: 79 }, ACTOR)).rejects.toThrow(NotFoundError);
    await expect(service.upsertRow('WAISTCOAT', 'MEN', SIZE_M.id, { CHEST: 96.3, WAIST: 79 }, ACTOR)).rejects.toThrow(InvalidInputError);
    await expect(service.upsertRow('SUIT', 'MEN', SIZE_M.id, {}, ACTOR)).rejects.toThrow(InvalidInputError);
    expect(prisma.sizeChartValue.deleteMany).not.toHaveBeenCalled();
    expect(prisma.sizeChartValue.createMany).not.toHaveBeenCalled();
  });

  it('BR-CAT-23: deletes one size row; a row that does not exist is 404 [TC-SIZECHART-001]', async () => {
    prisma.sizeChartValue.deleteMany.mockResolvedValueOnce({ count: 2 }).mockResolvedValueOnce({ count: 0 });

    await service.deleteRow('WAISTCOAT', 'MEN', SIZE_M.id, ACTOR);
    expect(prisma.sizeChartValue.deleteMany).toHaveBeenCalledWith({ where: { ...KEY, sizeId: SIZE_M.id } });
    await expect(service.deleteRow('WAISTCOAT', 'MEN', SIZE_M.id, ACTOR)).rejects.toThrow(NotFoundError);
  });

  describe('chart of a product', () => {
    it('BR-CAT-23: reads the chart of the product garment type and gender without hidden sizes [TC-SIZECHART-005]', async () => {
      products.findOne.mockResolvedValue({ id: 'p1', garmentType: 'WAISTCOAT', gender: 'MEN' });

      const chart = await service.getProductChart('p1');

      expect(products.findOne).toHaveBeenCalledWith('p1');
      expect(chart.rows.map((r) => r.code)).toEqual(['M']);
    });

    it('BR-CAT-23: a product whose chart has no rows gets an empty chart [TC-SIZECHART-005]', async () => {
      products.findOne.mockResolvedValue({ id: 'p1', garmentType: 'TROUSERS', gender: 'WOMEN' });
      prisma.sizeChartValue.findMany.mockResolvedValue([]);

      await expect(service.getProductChart('p1')).resolves.toEqual({
        garmentType: 'TROUSERS',
        gender: 'WOMEN',
        columns: ['WAIST', 'HIP', 'INSEAM'],
        rows: [],
      });
    });

    it.each([null, 'SUIT'])('BR-CAT-23: a product with garment type %s has no chart: 404 [TC-SIZECHART-006]', async (garmentType) => {
      products.findOne.mockResolvedValue({ id: 'p1', garmentType, gender: 'MEN' });
      await expect(service.getProductChart('p1')).rejects.toThrow(NotFoundError);
      expect(prisma.sizeChartValue.findMany).not.toHaveBeenCalled();
    });

    it('BR-CAT-23: a product that is not visible stays 404 [TC-SIZECHART-006]', async () => {
      products.findOne.mockRejectedValue(new NotFoundError('Product #p1 not found'));
      await expect(service.getProductChart('p1')).rejects.toThrow(NotFoundError);
    });
  });

  describe('ADR 0005: every Size chart row write is audited (ticket 89)', () => {
    it('upsert records the row values in mm before and after, keyed by garment type, gender and size', async () => {
      await service.upsertRow('WAISTCOAT', 'MEN', SIZE_M.id, { CHEST: 97, WAIST: 82 }, ACTOR);

      expect(audit.entries).toEqual([
        {
          actorUserId: ACTOR,
          action: 'size-chart-row.upsert',
          entityType: 'size-chart-row',
          entityId: `WAISTCOAT:MEN:${SIZE_M.id}`,
          before: { CHEST: 965 },
          after: { CHEST: 970 },
        },
      ]);
    });

    it('delete records the removed values; a size with no row (404) records nothing', async () => {
      prisma.sizeChartValue.deleteMany.mockResolvedValueOnce({ count: 2 }).mockResolvedValueOnce({ count: 0 });

      await service.deleteRow('WAISTCOAT', 'MEN', SIZE_M.id, ACTOR);
      await expect(service.deleteRow('WAISTCOAT', 'MEN', SIZE_L.id, ACTOR)).rejects.toThrow(NotFoundError);

      expect(audit.entries).toEqual([
        expect.objectContaining({ action: 'size-chart-row.delete', entityId: `WAISTCOAT:MEN:${SIZE_M.id}`, before: { CHEST: 965, WAIST: 820 } }),
      ]);
    });
  });
});
