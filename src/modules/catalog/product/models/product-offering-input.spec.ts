import { describe, expect, it } from 'vitest';
import { toOfferingColumns } from '#src/modules/catalog/product/models/product-offering-input.js';

describe('product offering input', () => {
  it('BR-CAT-20.1: input maps to columns; omitted values are left out, priceFrom becomes bigint and null clears it [TC-LAYER-004]', () => {
    expect(toOfferingColumns({})).toEqual({});
    expect(toOfferingColumns({ readyToWear: { enabled: false }, bespoke: { enabled: true, priceFrom: 1 } })).toEqual({
      readyToWearEnabled: false,
      bespokeEnabled: true,
      bespokePriceFrom: 1n,
    });
    expect(toOfferingColumns({ bespoke: { priceFrom: null } })).toEqual({ bespokePriceFrom: null });
  });
});
