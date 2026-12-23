import { describe, expect, it } from 'vitest';
import { salePriceStatus } from '#src/modules/catalog/pricing/models/sale-price-status.js';

const period = { startsAt: new Date('2026-12-24T00:00:00.000Z'), endsAt: new Date('2026-12-26T00:00:00.000Z') };

describe('salePriceStatus', () => {
  // `models/` nhận `now` làm tham số (ADR 0016); service truyền `clock.now()`.
  it.each([
    ['2026-12-23T23:59:59.999Z', 'UPCOMING'],
    ['2026-12-24T00:00:00.000Z', 'ACTIVE'],
    ['2026-12-25T23:59:59.999Z', 'ACTIVE'],
    ['2026-12-26T00:00:00.000Z', 'ENDED'],
    ['2026-12-26T00:00:00.001Z', 'ENDED'],
  ])('BR-PRC-03: at %s the sale price is %s: it applies in [startsAt, endsAt) [TC-CLOCK-009]', (at, expected) => {
    expect(salePriceStatus(period, new Date(at))).toBe(expected);
  });
});
