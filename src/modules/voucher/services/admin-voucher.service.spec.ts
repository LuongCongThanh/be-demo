import { beforeEach, describe, expect, it, vi } from 'vitest';
import { FakeClock } from '#src/infrastructure/clock/testing/fake-clock.js';
import { ConflictError, NotFoundError } from '#src/common/errors/business-errors.js';
import { InMemoryAuditLog } from '#src/infrastructure/audit/testing/in-memory-audit-log.js';
import type { Voucher } from '#src/modules/voucher/models/voucher.model.js';
import { AdminVoucherService } from '#src/modules/voucher/services/admin-voucher.service.js';
import type { VoucherRepository } from '#src/modules/voucher/services/contracts/voucher.repository.js';

const ACTOR = '00000000-0000-4000-8000-0000000000ad';
const VOUCHER: Voucher = {
  id: 'vc1',
  code: 'TET2027',
  type: 'PERCENT',
  value: 10,
  maxDiscount: 50_000,
  minSubtotal: 0,
  totalLimit: 100,
  perBuyerLimit: 1,
  usedCount: 0,
  startsAt: new Date('2027-01-01T00:00:00.000Z'),
  endsAt: new Date('2027-02-01T00:00:00.000Z'),
  isActive: true,
  createdAt: new Date('2026-12-22T00:00:00.000Z'),
  updatedAt: new Date('2026-12-22T00:00:00.000Z'),
};

describe('AdminVoucherService audit (ADR 0005, ticket 89)', () => {
  const vouchers = {
    create: vi.fn(),
    lockById: vi.fn(),
    update: vi.fn(),
    delete: vi.fn(),
  };
  let audit: InMemoryAuditLog;
  let service: AdminVoucherService;

  beforeEach(() => {
    vi.clearAllMocks();
    vouchers.create.mockResolvedValue(VOUCHER);
    vouchers.lockById.mockResolvedValue(VOUCHER);
    vouchers.update.mockImplementation(async (_id: string, changes: Partial<Voucher>) => ({ ...VOUCHER, ...changes }));
    // Runner của fake audit: ghi audit ngoài `run()` thì ném lỗi, lần chạy ném lỗi thì bỏ dòng audit của nó.
    audit = new InMemoryAuditLog();
    service = new AdminVoucherService(vouchers as unknown as VoucherRepository, audit.runner, audit, new FakeClock());
  });

  it('create records the voucher terms; the use counter is not part of the row', async () => {
    const { code, type, value, maxDiscount, startsAt, endsAt } = VOUCHER;

    await service.create({ code, type, value, maxDiscount, startsAt, endsAt }, ACTOR);

    expect(audit.entries).toEqual([
      {
        actorUserId: ACTOR,
        action: 'voucher.create',
        entityType: 'voucher',
        entityId: 'vc1',
        after: {
          code: 'TET2027',
          type: 'PERCENT',
          value: 10,
          maxDiscount: 50_000,
          minSubtotal: 0,
          totalLimit: 100,
          perBuyerLimit: 1,
          startsAt: '2027-01-01T00:00:00.000Z',
          endsAt: '2027-02-01T00:00:00.000Z',
          isActive: true,
        },
      },
    ]);
  });

  it('update records only the changed fields; the same values again record empty changes (Q12); delete records the voucher before', async () => {
    await service.update('vc1', { isActive: false }, ACTOR);
    await service.update('vc1', { isActive: true }, ACTOR);
    await service.remove('vc1', ACTOR);

    expect(audit.entries.map(({ action, before, after }) => ({ action, before, after }))).toEqual([
      { action: 'voucher.update', before: { isActive: true }, after: { isActive: false } },
      { action: 'voucher.update', before: {}, after: {} },
      { action: 'voucher.delete', before: expect.objectContaining({ code: 'TET2027', isActive: true }), after: undefined },
    ]);
  });

  it('a duplicate code (409), a used voucher (409) and an unknown id (404) record nothing', async () => {
    vouchers.create.mockResolvedValueOnce(null);
    await expect(service.create({ ...VOUCHER, code: 'DUP' }, ACTOR)).rejects.toThrow(ConflictError);
    vouchers.lockById.mockResolvedValue({ ...VOUCHER, usedCount: 3 });
    await expect(service.update('vc1', { value: 20 }, ACTOR)).rejects.toThrow(ConflictError);
    await expect(service.remove('vc1', ACTOR)).rejects.toThrow(ConflictError);
    vouchers.lockById.mockResolvedValue(null);
    await expect(service.update('missing', { isActive: false }, ACTOR)).rejects.toThrow(NotFoundError);

    expect(audit.entries).toEqual([]);
    expect(vouchers.delete).not.toHaveBeenCalled();
  });
});
