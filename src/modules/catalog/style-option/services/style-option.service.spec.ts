import { beforeEach, describe, expect, it, vi } from 'vitest';
import { NotFoundError } from '#src/common/errors/business-errors.js';
import { fakeTransactionContext } from '#src/infrastructure/database/testing/fake-transaction-context.js';
import { PrismaStyleOptionRepository } from '#src/modules/catalog/style-option/data/prisma-style-option.repository.js';
import { StyleOptionService } from '#src/modules/catalog/style-option/services/style-option.service.js';
import { StyleOptionImageService } from '#src/modules/catalog/style-option/services/style-option-image.service.js';
import { InMemoryAuditLog } from '#src/infrastructure/audit/testing/in-memory-audit-log.js';
import type { ImageStorage } from '#src/infrastructure/storage/storage.port.js';

const ACTOR = '00000000-0000-4000-8000-0000000000ad';

describe('StyleOptionService', () => {
  const prisma = { styleOption: { findMany: vi.fn(), findFirst: vi.fn(), create: vi.fn(), update: vi.fn(), delete: vi.fn() } };
  let service: StyleOptionService;
  let images: StyleOptionImageService;
  let audit: InMemoryAuditLog;
  const storage = { findImage: vi.fn(async () => ({ format: 'jpg', bytes: 1024 })), signUpload: vi.fn(() => ({})) };

  beforeEach(() => {
    vi.clearAllMocks();
    const { txHost, transactionRunner } = fakeTransactionContext({
      ...prisma,
      $transaction: (work: (tx: unknown) => Promise<unknown>) => work(prisma),
    });
    audit = new InMemoryAuditLog();
    audit.inTransaction = () => txHost.isTransactionActive();
    service = new StyleOptionService(new PrismaStyleOptionRepository(txHost), transactionRunner, audit);
    images = new StyleOptionImageService(service, new PrismaStyleOptionRepository(txHost), storage as unknown as ImageStorage, transactionRunner);
    prisma.styleOption.findFirst.mockResolvedValue({ id: 's1', kind: 'LAPEL' });
    prisma.styleOption.create.mockResolvedValue({ id: 's1', kind: 'LAPEL' });
  });

  it('BR-CAT-25.3: a lapel style is created with kind LAPEL and a collar style with kind COLLAR [TC-FAB-002]', async () => {
    await service.create('LAPEL', { name: 'Ve xuôi' }, ACTOR);
    await service.create('COLLAR', { name: 'Cổ Ý' }, ACTOR);
    expect(prisma.styleOption.create.mock.calls.map(([args]) => args.data)).toEqual([
      { name: 'Ve xuôi', kind: 'LAPEL' },
      { name: 'Cổ Ý', kind: 'COLLAR' },
    ]);
  });

  it('BR-CAT-25.3: lists and lookups are scoped to one kind [TC-FAB-002]', async () => {
    prisma.styleOption.findMany.mockResolvedValue([]);
    await service.list('COLLAR');
    await service.listVisible('LAPEL');
    expect(prisma.styleOption.findMany.mock.calls[0][0].where).toEqual({ kind: 'COLLAR' });
    expect(prisma.styleOption.findMany.mock.calls[1][0].where).toEqual({ kind: 'LAPEL', isHidden: false });
  });

  it('BR-CAT-25.3: a lapel style id sent to the collar routes is 404 and nothing changes [TC-FAB-002]', async () => {
    prisma.styleOption.findFirst.mockResolvedValue(null);
    await expect(service.update('COLLAR', 's1', { name: 'x' }, ACTOR)).rejects.toThrow(NotFoundError);
    await expect(service.remove('COLLAR', 's1', ACTOR)).rejects.toThrow(NotFoundError);
    expect(prisma.styleOption.update).not.toHaveBeenCalled();
    expect(prisma.styleOption.delete).not.toHaveBeenCalled();
  });

  it('BR-CAT-25.4, Q4: a style nothing references yet can be deleted [TC-FAB-003]', async () => {
    await service.remove('LAPEL', 's1', ACTOR);
    expect(prisma.styleOption.delete).toHaveBeenCalledWith({ where: { id: 's1' } });
  });

  describe('ADR 0005: every Style option write is audited (ticket 89)', () => {
    const STYLE = { id: 's1', kind: 'LAPEL', name: 'Ve xuôi', imageStorageKey: null, isHidden: false };
    const KEY = 'style-options/s1/00000000-0000-4000-8000-000000000001';

    it('create, update, image and delete each record one row on the style', async () => {
      prisma.styleOption.findFirst.mockResolvedValue(STYLE);
      prisma.styleOption.create.mockResolvedValue(STYLE);
      prisma.styleOption.update.mockResolvedValueOnce({ ...STYLE, isHidden: true }).mockResolvedValueOnce({ ...STYLE, imageStorageKey: KEY });

      await service.create('LAPEL', { name: 'Ve xuôi' }, ACTOR);
      await service.update('LAPEL', 's1', { isHidden: true }, ACTOR);
      await images.set('LAPEL', 's1', KEY, ACTOR);
      await service.remove('LAPEL', 's1', ACTOR);

      expect(audit.entries.map(({ action, entityType, entityId, before, after }) => ({ action, entityType, entityId, before, after }))).toEqual([
        {
          action: 'style-option.create',
          entityType: 'style-option',
          entityId: 's1',
          before: undefined,
          after: { kind: 'LAPEL', name: 'Ve xuôi', imageStorageKey: null, isHidden: false },
        },
        { action: 'style-option.update', entityType: 'style-option', entityId: 's1', before: { isHidden: false }, after: { isHidden: true } },
        {
          action: 'style-option.image-update',
          entityType: 'style-option',
          entityId: 's1',
          before: { imageStorageKey: null },
          after: { imageStorageKey: KEY },
        },
        {
          action: 'style-option.delete',
          entityType: 'style-option',
          entityId: 's1',
          before: expect.objectContaining({ name: 'Ve xuôi' }),
          after: undefined,
        },
      ]);
    });

    it('a style of the other kind (404) records nothing', async () => {
      prisma.styleOption.findFirst.mockResolvedValue(null);

      await expect(service.update('COLLAR', 's1', { name: 'x' }, ACTOR)).rejects.toThrow(NotFoundError);
      await expect(images.set('COLLAR', 's1', KEY, ACTOR)).rejects.toThrow(NotFoundError);
      expect(audit.entries).toEqual([]);
    });
  });
});
