import { beforeEach, describe, expect, it, vi } from 'vitest';
import { NotFoundError } from '#src/common/errors/business-errors.js';
import { fakeTransactionContext } from '#src/infrastructure/database/testing/fake-transaction-context.js';
import { PrismaStyleOptionRepository } from '#src/modules/catalog/style-option/data/prisma-style-option.repository.js';
import { StyleOptionService } from '#src/modules/catalog/style-option/services/style-option.service.js';

describe('StyleOptionService', () => {
  const prisma = { styleOption: { findMany: vi.fn(), findFirst: vi.fn(), create: vi.fn(), update: vi.fn(), delete: vi.fn() } };
  let service: StyleOptionService;

  beforeEach(() => {
    vi.clearAllMocks();
    const { txHost } = fakeTransactionContext({ ...prisma, $transaction: vi.fn() });
    service = new StyleOptionService(new PrismaStyleOptionRepository(txHost));
    prisma.styleOption.findFirst.mockResolvedValue({ id: 's1', kind: 'LAPEL' });
  });

  it('BR-CAT-25.3: a lapel style is created with kind LAPEL and a collar style with kind COLLAR [TC-FAB-002]', async () => {
    await service.create('LAPEL', { name: 'Ve xuôi' });
    await service.create('COLLAR', { name: 'Cổ Ý' });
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
    await expect(service.update('COLLAR', 's1', { name: 'x' })).rejects.toThrow(NotFoundError);
    await expect(service.remove('COLLAR', 's1')).rejects.toThrow(NotFoundError);
    expect(prisma.styleOption.update).not.toHaveBeenCalled();
    expect(prisma.styleOption.delete).not.toHaveBeenCalled();
  });

  it('BR-CAT-25.4, Q4: a style nothing references yet can be deleted [TC-FAB-003]', async () => {
    await service.remove('LAPEL', 's1');
    expect(prisma.styleOption.delete).toHaveBeenCalledWith({ where: { id: 's1' } });
  });
});
