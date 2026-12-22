import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ConflictError, InvalidInputError, NotFoundError } from '#src/common/errors/business-errors.js';
import { Prisma } from '#src/generated/prisma/client.js';
import { fakeTransactionContext } from '#src/infrastructure/database/testing/fake-transaction-context.js';
import { PrismaFabricRepository } from '#src/modules/catalog/fabric/data/prisma-fabric.repository.js';
import { FabricService } from '#src/modules/catalog/fabric/services/fabric.service.js';
import { FabricImageService } from '#src/modules/catalog/fabric/services/fabric-image.service.js';
import { InMemoryAuditLog } from '#src/infrastructure/audit/testing/in-memory-audit-log.js';
import type { ImageStorage } from '#src/infrastructure/storage/storage.port.js';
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
const ACTOR = '00000000-0000-4000-8000-0000000000ad';

describe('FabricService', () => {
  const prisma = {
    fabric: { findMany: vi.fn(), findUnique: vi.fn(), create: vi.fn(), update: vi.fn(), delete: vi.fn() },
    color: { findUnique: vi.fn() },
  };
  let service: FabricService;
  let images: FabricImageService;
  let audit: InMemoryAuditLog;
  const storage = { findImage: vi.fn(), signUpload: vi.fn(() => ({})) };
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
    audit = new InMemoryAuditLog();
    audit.inTransaction = () => txHost.isTransactionActive();
    service = new FabricService(new PrismaFabricRepository(txHost), options, products as unknown as ProductService, transactionRunner, audit);
    images = new FabricImageService(service, new PrismaFabricRepository(txHost), storage as unknown as ImageStorage, transactionRunner, audit);
    prisma.color.findUnique.mockResolvedValue({ id: 'c1', isHidden: false });
    prisma.fabric.findUnique.mockResolvedValue({ id: 'f1', isHidden: false, color: { id: 'c1' } });
    // Lần ghi trả Vải đã lưu: service đọc nó để ghi audit (ticket 89).
    prisma.fabric.create.mockResolvedValue({ id: 'f1', isHidden: false, color: { id: 'c1' } });
    prisma.fabric.update.mockResolvedValue({ id: 'f1', isHidden: false, color: { id: 'c1' } });
    prisma.fabric.delete.mockResolvedValue({});
  });

  it('BR-CAT-24.1: creates a fabric with a visible palette color [TC-FAB-001]', async () => {
    await service.create(NEW_FABRIC, ACTOR);
    expect(prisma.fabric.create.mock.calls[0][0].data).toEqual(NEW_FABRIC);
  });

  it('BR-CAT-11: a hidden or unknown color is 400 and nothing is written [TC-FAB-001]', async () => {
    prisma.color.findUnique.mockResolvedValueOnce({ id: 'c1', isHidden: true }).mockResolvedValueOnce(null);
    await expect(service.create(NEW_FABRIC, ACTOR)).rejects.toThrow(InvalidInputError);
    await expect(service.create(NEW_FABRIC, ACTOR)).rejects.toThrow(InvalidInputError);
    expect(prisma.fabric.create).not.toHaveBeenCalled();
  });

  it('BR-CAT-11: an update that keeps the color does not re-check it, so a fabric keeps a color hidden later [TC-FAB-001]', async () => {
    await service.update('f1', { name: 'Đổi tên', colorId: 'c1' }, ACTOR);
    await service.update('f1', { composition: '90% len, 10% cashmere' }, ACTOR);
    expect(prisma.color.findUnique).not.toHaveBeenCalled();
  });

  it('BR-CAT-11: moving a fabric to a hidden color is 400 [TC-FAB-001]', async () => {
    prisma.color.findUnique.mockResolvedValue({ id: 'c2', isHidden: true });
    await expect(service.update('f1', { colorId: 'c2' }, ACTOR)).rejects.toThrow(InvalidInputError);
    expect(prisma.fabric.update).not.toHaveBeenCalled();
  });

  it('BR-CAT-24.1: an out-of-range Super on update is 400 [TC-FAB-001]', async () => {
    await expect(service.update('f1', { superGrade: 251 }, ACTOR)).rejects.toThrow(InvalidInputError);
  });

  it('BR-CAT-24.1: maps a duplicate code to 409 [TC-FAB-001]', async () => {
    prisma.fabric.create.mockRejectedValue(
      new Prisma.PrismaClientKnownRequestError('dup', { code: 'P2002', clientVersion: 'x', meta: { target: ['code'] } }),
    );
    await expect(service.create(NEW_FABRIC, ACTOR)).rejects.toThrow(ConflictError);
  });

  it('BR-CAT-24.4: deleting a fabric that a product lists is 409 [TC-FAB-003]', async () => {
    prisma.fabric.delete.mockRejectedValue(new Prisma.PrismaClientKnownRequestError('fk', { code: 'P2003', clientVersion: 'x' }));
    await expect(service.remove('f1', ACTOR)).rejects.toThrow(ConflictError);
  });

  it('BR-CAT-24.4: deleting or updating an unknown fabric is 404 [TC-FAB-003]', async () => {
    prisma.fabric.findUnique.mockResolvedValue(null);
    await expect(service.remove('nope', ACTOR)).rejects.toThrow(NotFoundError);
    await expect(service.update('nope', { name: 'x' }, ACTOR)).rejects.toThrow(NotFoundError);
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
    await service.update('f1', { isHidden: true }, ACTOR);
    expect(transactions).toBe(1);
    expect(prisma.fabric.update.mock.invocationCallOrder[0]).toBeLessThan(products.assertFabricHideAllowed.mock.invocationCallOrder[0]);
    expect(products.assertFabricHideAllowed).toHaveBeenCalledWith('f1');
  });

  it('BR-CAT-20.5: a refused hide propagates the 400 [TC-FAB-007]', async () => {
    products.assertFabricHideAllowed.mockRejectedValueOnce(new InvalidInputError('loses last offering'));
    await expect(service.update('f1', { isHidden: true }, ACTOR)).rejects.toThrow(InvalidInputError);
  });

  it('BR-CAT-24.3: showing a fabric or hiding an already hidden one needs no product check [TC-FAB-003]', async () => {
    await service.update('f1', { isHidden: false }, ACTOR);
    prisma.fabric.findUnique.mockResolvedValue({ id: 'f1', isHidden: true, color: { id: 'c1' } });
    await service.update('f1', { isHidden: true }, ACTOR);
    expect(products.assertFabricHideAllowed).not.toHaveBeenCalled();
    // Mỗi lần sửa vẫn một giao dịch riêng để dòng audit cùng commit (ticket 89); chỉ không kiểm Sản phẩm.
    expect(transactions).toBe(2);
  });

  describe('ADR 0005: every Fabric write is audited (ticket 89)', () => {
    const FABRIC = {
      id: 'f1',
      code: 'VBC-110',
      name: 'Vitale Barberis Canonico Super 110',
      composition: '100% len',
      superGrade: 110,
      weightGramsPerMeter: 260,
      pattern: 'SOLID',
      season: 'ALL_SEASON',
      source: 'IN_STORE',
      color: { id: 'c1', code: 'NAVY', name: 'Xanh navy', hex: '#000080' },
      imageStorageKey: null,
      isHidden: false,
    };
    const KEY = 'fabrics/f1/00000000-0000-4000-8000-000000000001';

    it('create records the new fabric with its color id', async () => {
      prisma.fabric.create.mockResolvedValue(FABRIC);

      await service.create(NEW_FABRIC, ACTOR);

      expect(audit.entries).toEqual([expect.objectContaining({ actorUserId: ACTOR, action: 'fabric.create', entityType: 'fabric', entityId: 'f1' })]);
      expect(audit.entries[0].after).toMatchObject({ code: 'VBC-110', colorId: 'c1', isHidden: false });
    });

    it('update records only the changed fields; delete records the fabric before', async () => {
      prisma.fabric.findUnique.mockResolvedValue(FABRIC);
      prisma.fabric.update.mockResolvedValue({ ...FABRIC, name: 'Đổi tên' });

      await service.update('f1', { name: 'Đổi tên' }, ACTOR);
      await service.remove('f1', ACTOR);

      expect(audit.entries.map(({ action, before, after }) => ({ action, before, after }))).toEqual([
        { action: 'fabric.update', before: { name: FABRIC.name }, after: { name: 'Đổi tên' } },
        { action: 'fabric.delete', before: expect.objectContaining({ code: 'VBC-110' }), after: undefined },
      ]);
    });

    it('setting the image records the storage key change; a rejected upload (422) records nothing', async () => {
      prisma.fabric.findUnique.mockResolvedValue(FABRIC);
      prisma.fabric.update.mockResolvedValue({ ...FABRIC, imageStorageKey: KEY });
      storage.findImage.mockResolvedValueOnce(null).mockResolvedValueOnce({ format: 'jpg', bytes: 1024 });

      await expect(images.set('f1', KEY, ACTOR)).rejects.toThrow();
      await images.set('f1', KEY, ACTOR);

      expect(audit.entries).toEqual([
        expect.objectContaining({
          action: 'fabric.image-update',
          entityId: 'f1',
          before: { imageStorageKey: null },
          after: { imageStorageKey: KEY },
        }),
      ]);
    });

    it('a delete refused because products list the fabric (409) records nothing', async () => {
      prisma.fabric.delete.mockRejectedValue(
        new Prisma.PrismaClientKnownRequestError('fk', { code: 'P2003', clientVersion: 'x', meta: { field_name: 'fabric_id' } }),
      );

      await expect(service.remove('f1', ACTOR)).rejects.toThrow(ConflictError);
      expect(audit.entries).toEqual([]);
    });
  });
});
