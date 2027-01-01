import { describe, expect, it } from 'vitest';
import {
  cumulativeRefund,
  isDeeplyDiscounted,
  isReasonAllowed,
  isWithinReturnWindow,
  lineRefund,
  returnableQuantity,
  returnShippingPaidBy,
} from '#src/modules/returns-refunds/models/return-policy.js';
import type { ReturnRecord, ReturnStatus } from '#src/modules/returns-refunds/models/return.model.js';

const DELIVERED_AT = new Date('2027-01-01T00:00:00.000Z');
const WEEK = 7 * 24 * 60 * 60_000;

describe('return policy', () => {
  it.each([
    ['1 ms before the limit', WEEK - 1, true],
    ['exactly 7 x 24 hours', WEEK, true],
    ['1 ms past the limit', WEEK + 1, false],
    ['1 second past the limit', WEEK + 1_000, false],
  ])('BR-RET-01: %s after delivery gives %s [TC-RTN-001]', (_case, elapsed, allowed) => {
    expect(isWithinReturnWindow(DELIVERED_AT, new Date(DELIVERED_AT.getTime() + elapsed))).toBe(allowed);
  });

  it.each([
    [200_000n, 200_000n, false],
    [200_000n, 100_001n, false],
    [200_000n, 100_000n, false],
    [200_000n, 99_999n, true],
    [199_999n, 100_000n, false],
    [199_999n, 99_999n, true],
  ])('BR-RET-03, BR-PRC-04: list price %s sold at %s is more than 50%% off: %s [TC-RTN-003]', (listPrice, unitPrice, deep) => {
    expect(isDeeplyDiscounted({ listPrice, unitPrice })).toBe(deep);
  });

  it.each([
    ['CHANGED_MIND', 99_999n, false],
    ['CHANGED_MIND', 100_000n, true],
    ['DEFECTIVE', 99_999n, true],
    ['WRONG_ITEM', 99_999n, true],
  ] as const)('BR-RET-03, BR-RET-10: reason %s on an item of 200,000 sold at %s is allowed: %s [TC-RTN-003]', (reason, unitPrice, allowed) => {
    expect(isReasonAllowed(reason, { listPrice: 200_000n, unitPrice })).toBe(allowed);
  });

  it('BR-RET-06, BR-RET-10: the shop pays the return shipping for its own faults, the customer for a change of mind [TC-RTN-004]', () => {
    expect((['DEFECTIVE', 'WRONG_ITEM', 'CHANGED_MIND'] as const).map(returnShippingPaidBy)).toEqual(['SHOP', 'SHOP', 'CUSTOMER']);
  });

  const past = (status: ReturnStatus, quantityReturned: number, quantityAccepted: number | null): ReturnRecord => ({
    id: status,
    orderId: 'order-1',
    status,
    requestedAt: DELIVERED_AT,
    channel: 'ZALO',
    reason: 'DEFECTIVE',
    notes: null,
    receivedAt: null,
    decidedAt: null,
    items: [{ id: `${status}-1`, orderItemId: 'line-1', quantityReturned, quantityAccepted, restock: null, refundAmount: null }],
  });

  it('BR-RET-08: accepted units and units in an undecided return cannot be returned again, refused units can [TC-RTN-002]', () => {
    const line = { id: 'line-1', quantity: 10 };
    expect(returnableQuantity(line, [])).toBe(10);
    expect(returnableQuantity(line, [past('ACCEPTED', 4, 1), past('RECORDED', 2, null), past('RECEIVED', 3, null), past('REJECTED', 9, 0)])).toBe(4);
    expect(returnableQuantity({ id: 'line-2', quantity: 1 }, [past('ACCEPTED', 4, 4)])).toBe(1);
  });

  it('BR-RET-07: 3 x 200,000 with a 60,000 voucher refunds 180,000 for one unit [TC-RTN-010]', () => {
    expect(lineRefund({ unitPrice: 200_000n, quantity: 3, voucherDiscount: 60_000n }, 0, 1)).toBe(180_000n);
  });

  it('BR-RET-07: 3 x 100 with a 1 VND voucher refunds 99, 100, 100 one by one, and 299 at once [TC-RTN-010]', () => {
    const line = { unitPrice: 100n, quantity: 3, voucherDiscount: 1n };
    expect([0, 1, 2].map((before) => lineRefund(line, before, 1))).toEqual([99n, 100n, 100n]);
    expect(lineRefund(line, 0, 3)).toBe(299n);
  });

  it('BR-RET-07: for any price, voucher and split, refunds are never negative and sum to what the buyer paid [TC-RTN-010]', () => {
    // Bộ sinh có hạt giống cố định: lần đỏ nào cũng chạy lại được.
    let seed = 34;
    const next = (max: number) => {
      seed = (seed * 1_103_515_245 + 12_345) % 2_147_483_648;
      return seed % (max + 1);
    };
    for (let run = 0; run < 2_000; run++) {
      const quantity = next(11) + 1;
      const unitPrice = BigInt(next(5_000_000) + 1);
      const subtotal = unitPrice * BigInt(quantity);
      const voucherDiscount = (subtotal * BigInt(next(1_000))) / 1_000n;
      const line = { unitPrice, quantity, voucherDiscount };
      let accepted = 0;
      let refunded = 0n;
      while (accepted < quantity) {
        const units = next(quantity - accepted - 1) + 1;
        const refund = lineRefund(line, accepted, units);
        expect(refund).toBeGreaterThanOrEqual(0n);
        accepted += units;
        refunded += refund;
        expect(refunded).toBe(cumulativeRefund(line, accepted));
      }
      expect(refunded).toBe(subtotal - voucherDiscount);
    }
  });
});
