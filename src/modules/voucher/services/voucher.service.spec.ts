import { describe, expect, it, vi } from 'vitest';
import { FakeClock } from '#src/infrastructure/clock/testing/fake-clock.js';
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

    await new VoucherService(repository, new FakeClock()).releaseUsage(ORDER);

    expect(repository.releaseUsageOfOrder).toHaveBeenCalledWith(ORDER);
    expect(repository.decrementUsedCount).toHaveBeenCalledWith(VOUCHER);
  });

  it('BR-VCH-08: an order without a voucher, or whose usage was already released, changes no count [TC-ORD-005]', async () => {
    const repository = new FakeVoucherRepository();
    repository.releaseUsageOfOrder.mockResolvedValue(null);

    await new VoucherService(repository, new FakeClock()).releaseUsage(ORDER);

    expect(repository.decrementUsedCount).not.toHaveBeenCalled();
  });
});

describe('VoucherService.evaluate', () => {
  const NOW = new Date('2026-12-23T08:00:00.000Z');
  const START = new Date('2026-12-20T00:00:00.000Z');
  const END = new Date('2026-12-31T00:00:00.000Z');
  const buyer = { userId: 'buyer-1', phone: '0900000001' };
  const UNAVAILABLE = 'Voucher "SALE10" is unavailable or does not meet its conditions';
  const BUYER_LIMIT = 'Voucher "SALE10" has reached this buyer\'s usage limit';

  function voucher(overrides: Record<string, unknown> = {}) {
    return {
      id: VOUCHER,
      code: 'SALE10',
      type: 'FIXED',
      value: 10_000,
      maxDiscount: null,
      minSubtotal: 200_000,
      totalLimit: 5,
      perBuyerLimit: 2,
      usedCount: 4,
      startsAt: START,
      endsAt: END,
      isActive: true,
      createdAt: START,
      updatedAt: START,
      ...overrides,
    };
  }

  function evaluate(at: Date, subtotal: number, overrides: Record<string, unknown> = {}, buyerUses = 1) {
    const repository = new FakeVoucherRepository();
    repository.findByCode.mockResolvedValue(voucher(overrides));
    repository.countUsages.mockResolvedValue(buyerUses);
    return new VoucherService(repository, new FakeClock(at)).evaluate('SALE10', buyer, subtotal);
  }

  it.each([
    ['starts 1 ms later is refused', new Date(START.getTime() - 1), 250_000, {}, 1, UNAVAILABLE],
    ['has just started applies', START, 250_000, {}, 1, null],
    ['ends 1 ms later applies', new Date(END.getTime() - 1), 250_000, {}, 1, null],
    ['ended at this instant is refused', END, 250_000, {}, 1, UNAVAILABLE],
    ['is switched off is refused', NOW, 250_000, { isActive: false }, 1, UNAVAILABLE],
    ['gets a subtotal 1 VND below the minimum is refused', NOW, 199_999, {}, 1, UNAVAILABLE],
    ['gets a subtotal equal to the minimum applies', NOW, 200_000, {}, 1, null],
    ['gets a subtotal above the minimum applies', NOW, 250_000, {}, 1, null],
    ['has used its last total use is refused', NOW, 250_000, { usedCount: 5 }, 1, UNAVAILABLE],
    ['has no total limit applies', NOW, 250_000, { totalLimit: null, usedCount: 999 }, 1, null],
    ['was used by this buyer up to the per-buyer limit is refused', NOW, 250_000, {}, 2, BUYER_LIMIT],
    ['has no per-buyer limit applies', NOW, 250_000, { perBuyerLimit: null }, 9, null],
  ] as const)('BR-VCH-04: by the clock, a voucher that %s [TC-CLOCK-010]', async (_case, at, subtotal, overrides, buyerUses, error) => {
    const result = evaluate(at, subtotal, overrides, buyerUses);

    if (error) await expect(result).rejects.toThrow(error);
    else await expect(result).resolves.toMatchObject({ id: VOUCHER, code: 'SALE10', value: 10_000 });
  });
});
