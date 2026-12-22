import { ConflictError, NotFoundError } from '#src/common/errors/business-errors.js';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { Prisma } from '#src/generated/prisma/client.js';
import { InMemoryAuditLog } from '#src/infrastructure/audit/testing/in-memory-audit-log.js';
import { ProductOptionService } from '#src/modules/catalog/product-option/services/product-option.service.js';
import { fakeTransactionContext } from '#src/infrastructure/database/testing/fake-transaction-context.js';
import { PrismaProductOptionRepository } from '#src/modules/catalog/product-option/data/prisma-product-option.repository.js';

const ACTOR = '00000000-0000-4000-8000-0000000000ad';

describe('ProductOptionService', () => {
  const prisma = {
    size: { findMany: vi.fn(), findUnique: vi.fn(), create: vi.fn(), update: vi.fn() },
    color: { findMany: vi.fn(), findUnique: vi.fn(), create: vi.fn(), update: vi.fn() },
    $transaction: vi.fn(),
  };
  let service: ProductOptionService;
  let audit: InMemoryAuditLog;

  beforeEach(() => {
    vi.clearAllMocks();
    prisma.$transaction.mockImplementation((callback: (tx: unknown) => unknown) => callback(prisma));
    const { txHost, transactionRunner } = fakeTransactionContext(prisma);
    audit = new InMemoryAuditLog();
    audit.inTransaction = () => txHost.isTransactionActive();
    service = new ProductOptionService(new PrismaProductOptionRepository(txHost), transactionRunner, audit);
    prisma.size.findUnique.mockResolvedValue({ id: 's1', code: 'M', name: 'M', sortOrder: 1, isHidden: false });
    prisma.color.findUnique.mockResolvedValue({ id: 'c1', code: 'WHT', name: 'Trắng', hex: '#FFFFFF', isHidden: false });
  });

  it('public lists exclude hidden options; back-office lists include them', async () => {
    await service.listSizes(false);
    await service.listSizes(true);
    await service.listColors(false);

    expect(prisma.size.findMany.mock.calls[0][0].where).toEqual({ isHidden: false });
    expect(prisma.size.findMany.mock.calls[1][0].where).toEqual({});
    expect(prisma.size.findMany.mock.calls[0][0].orderBy).toEqual([{ sortOrder: 'asc' }, { code: 'asc' }]);
    expect(prisma.color.findMany.mock.calls[0][0].where).toEqual({ isHidden: false });
  });

  it('normalises hex to uppercase on create and update', async () => {
    prisma.color.create.mockResolvedValue({ id: 'c2', code: 'WHT', name: 'Trắng', hex: '#FFFFFF', isHidden: false });
    prisma.color.update.mockResolvedValue({ id: 'c1', code: 'WHT', name: 'Trắng', hex: '#ABCDEF', isHidden: false });
    await service.createColor({ code: 'WHT', name: 'Trắng', hex: '#ffffff' }, ACTOR);
    await service.updateColor('c1', { hex: '#abcdef' }, ACTOR);
    await service.updateColor('c1', { name: 'Trắng ngà' }, ACTOR);

    expect(prisma.color.create.mock.calls[0][0].data.hex).toBe('#FFFFFF');
    expect(prisma.color.update.mock.calls[0][0].data.hex).toBe('#ABCDEF');
    expect(prisma.color.update.mock.calls[1][0].data).toEqual({ name: 'Trắng ngà' });
  });

  it('maps a duplicate code to 409 and records no audit row', async () => {
    const dup = new Prisma.PrismaClientKnownRequestError('dup', {
      code: 'P2002',
      clientVersion: 'x',
      meta: { target: ['code'] },
    });
    prisma.size.create.mockRejectedValue(dup);
    prisma.color.create.mockRejectedValue(dup);

    await expect(service.createSize({ code: 'M', name: 'M', sortOrder: 1 }, ACTOR)).rejects.toThrow(ConflictError);
    await expect(service.createColor({ code: 'W', name: 'W', hex: '#000000' }, ACTOR)).rejects.toThrow(ConflictError);
    expect(audit.entries).toEqual([]);
  });

  it('updateSize passes the patch through', async () => {
    prisma.size.update.mockResolvedValue({ id: 's1', code: 'M', name: 'M', sortOrder: 1, isHidden: true });
    await service.updateSize('s1', { isHidden: true }, ACTOR);
    expect(prisma.size.update).toHaveBeenCalledWith(expect.objectContaining({ where: { id: 's1' }, data: { isHidden: true } }));
  });

  describe('ADR 0005: every Size and Color write is audited (ticket 89)', () => {
    it('create records the new option with the actor', async () => {
      prisma.size.create.mockResolvedValue({ id: 's2', code: 'L', name: 'L', sortOrder: 2, isHidden: false });

      await service.createSize({ code: 'L', name: 'L', sortOrder: 2 }, ACTOR);

      expect(audit.entries).toEqual([
        {
          actorUserId: ACTOR,
          action: 'size.create',
          entityType: 'size',
          entityId: 's2',
          after: { code: 'L', name: 'L', sortOrder: 2, isHidden: false },
        },
      ]);
    });

    it('update records only the changed fields', async () => {
      prisma.color.update.mockResolvedValue({ id: 'c1', code: 'WHT', name: 'Trắng', hex: '#FFFFFF', isHidden: true });

      await service.updateColor('c1', { isHidden: true }, ACTOR);

      expect(audit.entries).toEqual([
        expect.objectContaining({ action: 'color.update', entityId: 'c1', before: { isHidden: false }, after: { isHidden: true } }),
      ]);
    });

    it('an unknown option is 404 and records nothing', async () => {
      prisma.size.findUnique.mockResolvedValue(null);

      await expect(service.updateSize('missing', { isHidden: true }, ACTOR)).rejects.toThrow(NotFoundError);
      expect(prisma.size.update).not.toHaveBeenCalled();
      expect(audit.entries).toEqual([]);
    });
  });
});
