import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ConflictError, InvalidInputError, NotFoundError } from '#src/common/errors/business-errors.js';
import { Prisma } from '#src/generated/prisma/client.js';
import { fakeTransactionContext } from '#src/infrastructure/database/testing/fake-transaction-context.js';
import { PrismaFabricRepository } from '#src/modules/catalog/fabric/data/prisma-fabric.repository.js';
import { FabricService } from '#src/modules/catalog/fabric/services/fabric.service.js';
import type { ProductOptionService } from '#src/modules/catalog/product-option/services/product-option.service.js';
import type { ProductService } from '#src/modules/catalog/product/services/product.service.js';

const NEW_FABRIC = {
  code: 'VBC-110',
  name: 'Vitale Barberis Canonico Super 110',
  composition: '100% len',
  superGrade: 110,
  weightGramsPerMeter: 260,
  pattern: 'SOLID',
  season: 'ALL_SEASON',
  source: 'IN_STORE',
  colorId: 'c1',
} as const;

describe('FabricService', () => {
  const prisma = {
    fabric: { findMany: vi.fn(), findUnique: vi.fn(), create: vi.fn(), update: vi.fn(), delete: vi.fn() },
    color: { findUnique: vi.fn() },
  };
  let service: FabricService;
  const products = { assertFabricHideAllowed: vi.fn() };
  let transactions = 0;

  beforeEach(() => {
    vi.clearAllMocks();
    const { txHost, transactionRunner } = fakeTransactionContext({
      ...prisma,
      $transaction: (work: (tx: unknown) => Promise<unknown>) => {
        transactions++;
        return work(prisma);
      },
    });
    transactions = 0;
    // Chỉ `findColor` của service công khai product-option được dùng (luật 6: không import adapter của feature khác).
    const options = { findColor: (id: string) => prisma.color.findUnique({ where: { id } }) } as unknown as ProductOptionService;
    service = new FabricService(new PrismaFabricRepository(txHost), options, products as unknown as ProductService, transactionRunner);
    prisma.color.findUnique.mockResolvedValue({ id: 'c1', isHidden: false });
    prisma.fabric.findUnique.mockResolvedValue({ id: 'f1', isHidden: false, color: { id: 'c1' } });
  });

  it('BR-CAT-24.1: creates a fabric with a visible palette color [TC-FAB-001]', async () => {
    await service.create(NEW_FABRIC);
    expect(prisma.fabric.create.mock.calls[0][0].data).toEqual(NEW_FABRIC);
  });

  it('BR-CAT-11: a hidden or unknown color is 400 and nothing is written [TC-FAB-001]', async () => {
    prisma.color.findUnique.mockResolvedValueOnce({ id: 'c1', isHidden: true }).mockResolvedValueOnce(null);
    await expect(service.create(NEW_FABRIC)).rejects.toThrow(InvalidInputError);
    await expect(service.create(NEW_FABRIC)).rejects.toThrow(InvalidInputError);
    expect(prisma.fabric.create).not.toHaveBeenCalled();
  });

  it('BR-CAT-11: an update that keeps the color does not re-check it, so a fabric keeps a color hidden later [TC-FAB-001]', async () => {
    await service.update('f1', { name: 'Đổi tên', colorId: 'c1' });
    await service.update('f1', { composition: '90% len, 10% cashmere' });
    expect(prisma.color.findUnique).not.toHaveBeenCalled();
  });

  it('BR-CAT-11: moving a fabric to a hidden color is 400 [TC-FAB-001]', async () => {
    prisma.color.findUnique.mockResolvedValue({ id: 'c2', isHidden: true });
    await expect(service.update('f1', { colorId: 'c2' })).rejects.toThrow(InvalidInputError);
    expect(prisma.fabric.update).not.toHaveBeenCalled();
  });

  it('BR-CAT-24.1: an out-of-range Super on update is 400 [TC-FAB-001]', async () => {
    await expect(service.update('f1', { superGrade: 251 })).rejects.toThrow(InvalidInputError);
  });

  it('BR-CAT-24.1: maps a duplicate code to 409 [TC-FAB-001]', async () => {
    prisma.fabric.create.mockRejectedValue(
      new Prisma.PrismaClientKnownRequestError('dup', { code: 'P2002', clientVersion: 'x', meta: { target: ['code'] } }),
    );
    await expect(service.create(NEW_FABRIC)).rejects.toThrow(ConflictError);
  });

  it('BR-CAT-24.4: deleting a fabric that a product lists is 409 [TC-FAB-003]', async () => {
    prisma.fabric.delete.mockRejectedValue(new Prisma.PrismaClientKnownRequestError('fk', { code: 'P2003', clientVersion: 'x' }));
    await expect(service.remove('f1')).rejects.toThrow(ConflictError);
  });

  it('BR-CAT-24.4: deleting or updating an unknown fabric is 404 [TC-FAB-003]', async () => {
    prisma.fabric.findUnique.mockResolvedValue(null);
    await expect(service.remove('nope')).rejects.toThrow(NotFoundError);
    await expect(service.update('nope', { name: 'x' })).rejects.toThrow(NotFoundError);
  });

  it('BR-CAT-24.2, 24.3: the public list asks only for visible fabrics with the filter [TC-FAB-005]', async () => {
    prisma.fabric.findMany.mockResolvedValue([]);
    await service.listVisible({ season: 'AUTUMN_WINTER', colorCode: 'NAVY' });
    expect(prisma.fabric.findMany.mock.calls[0][0].where).toEqual({
      isHidden: false,
      season: 'AUTUMN_WINTER',
      pattern: undefined,
      color: { code: 'NAVY' },
    });
  });

  it('BR-CAT-20.5: hiding a visible fabric writes and checks the products in one transaction [TC-FAB-007]', async () => {
    await service.update('f1', { isHidden: true });
    expect(transactions).toBe(1);
    expect(prisma.fabric.update.mock.invocationCallOrder[0]).toBeLessThan(products.assertFabricHideAllowed.mock.invocationCallOrder[0]);
    expect(products.assertFabricHideAllowed).toHaveBeenCalledWith('f1');
  });

  it('BR-CAT-20.5: a refused hide propagates the 400 [TC-FAB-007]', async () => {
    products.assertFabricHideAllowed.mockRejectedValueOnce(new InvalidInputError('loses last offering'));
    await expect(service.update('f1', { isHidden: true })).rejects.toThrow(InvalidInputError);
  });

  it('BR-CAT-24.3: showing a fabric or hiding an already hidden one needs no product check [TC-FAB-003]', async () => {
    await service.update('f1', { isHidden: false });
    prisma.fabric.findUnique.mockResolvedValue({ id: 'f1', isHidden: true, color: { id: 'c1' } });
    await service.update('f1', { isHidden: true });
    expect(products.assertFabricHideAllowed).not.toHaveBeenCalled();
    expect(transactions).toBe(0);
  });
});
