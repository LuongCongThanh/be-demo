import { describe, expect, it, vi } from 'vitest';
import { VoucherService } from '#src/modules/voucher/services/voucher.service.js';
import { VoucherRepository } from '#src/modules/voucher/services/contracts/voucher.repository.js';

class FakeVoucherRepository extends VoucherRepository {
  findPage = vi.fn();
  findById = vi.fn();
  findByCode = vi.fn();
  lockById = vi.fn();
  create = vi.fn();
  update = vi.fn();
  delete = vi.fn();
  countUsages = vi.fn();
  incrementUsedCount = vi.fn();
  addUsage = vi.fn();
  releaseUsageOfOrder = vi.fn();
  decrementUsedCount = vi.fn();
}

const ORDER = '44444444-4444-4444-8444-444444444444';
const VOUCHER = '55555555-5555-4555-8555-555555555555';

describe('VoucherService.releaseUsage', () => {
  it('BR-VCH-08: releases the order usage and gives the use back to the voucher [TC-ORD-005]', async () => {
    const repository = new FakeVoucherRepository();
    repository.releaseUsageOfOrder.mockResolvedValue(VOUCHER);

    await new VoucherService(repository).releaseUsage(ORDER);

    expect(repository.releaseUsageOfOrder).toHaveBeenCalledWith(ORDER);
    expect(repository.decrementUsedCount).toHaveBeenCalledWith(VOUCHER);
  });

  it('BR-VCH-08: an order without a voucher, or whose usage was already released, changes no count [TC-ORD-005]', async () => {
    const repository = new FakeVoucherRepository();
    repository.releaseUsageOfOrder.mockResolvedValue(null);

    await new VoucherService(repository).releaseUsage(ORDER);

    expect(repository.decrementUsedCount).not.toHaveBeenCalled();
  });
});
