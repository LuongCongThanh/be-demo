import { Logger } from '@nestjs/common';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ShippingFeeService } from '#src/modules/fulfillment/services/shipping-fee.service.js';
import { FakeGhnClient } from '#src/modules/fulfillment/testing/fake-ghn-client.js';
import { InMemoryGhnWardMappingRepository } from '#src/modules/fulfillment/testing/in-memory-ghn-ward-mapping.repository.js';

const REQUEST = { wardCode: '26740', address: '12 Lê Lợi', weightGrams: 1_200, fallbackFee: 30_000 };
const TARGET = { ghnProvinceId: 1_000_001, ghnProvinceName: 'Hồ Chí Minh', ghnWardId: 1_003_646, ghnWardName: 'Phường Sài Gòn' };

function createService({ mapped = true } = {}) {
  const mappings = new InMemoryGhnWardMappingRepository();
  if (mapped) mappings.rows.set('26740', { wardCode: '26740', ...TARGET, verifiedById: null });
  const ghn = new FakeGhnClient();
  return { service: new ShippingFeeService(mappings, ghn), ghn, mappings };
}

describe('ShippingFeeService', () => {
  const warn = vi.spyOn(Logger.prototype, 'warn');
  beforeEach(() => warn.mockReset().mockImplementation(() => undefined));
  afterEach(() => vi.clearAllMocks());

  it('BR-SHP-01: returns the GHN fee for the GHN ward ID, the full address and the weight', async () => {
    const { service, ghn } = createService();
    ghn.feeAnswers.push({ kind: 'fee', fee: 41_500 });

    await expect(service.quote(REQUEST)).resolves.toEqual({ fee: 41_500, isFallback: false });

    expect(ghn.feeRequests).toEqual([
      { ghnWardId: 1_003_646, address: '12 Lê Lợi, Phường Sài Gòn, Hồ Chí Minh', weightGrams: 1_200, serviceTypeId: 2 },
    ]);
    expect(warn).not.toHaveBeenCalled();
  });

  it.each([
    [19_999, 2],
    [20_000, 5],
  ])('BR-SHP-01: a parcel of %i g uses GHN service type %i', async (weightGrams, serviceTypeId) => {
    const { service, ghn } = createService();

    await service.quote({ ...REQUEST, weightGrams });

    expect(ghn.feeRequests).toEqual([expect.objectContaining({ weightGrams, serviceTypeId })]);
  });

  it.each([
    ['does not answer', { kind: 'unavailable', message: 'GHN is unavailable' }, 'GHN is unavailable'],
    ['refuses', { kind: 'rejected', message: 'WARD_IS_INVALID: sai' }, 'WARD_IS_INVALID: sai'],
  ] as const)('BR-SHP-02: GHN %s: the fallback fee, with the reason in the log', async (_case, answer, reason) => {
    const { service, ghn } = createService();
    ghn.feeAnswers.push(answer);

    await expect(service.quote(REQUEST)).resolves.toEqual({ fee: 30_000, isFallback: true });

    expect(warn).toHaveBeenCalledExactlyOnceWith(`shipping_fee_fallback ward 26740: ${reason}`);
  });

  it('BR-SHP-02: a ward without a GHN mapping gets the fallback fee without asking GHN', async () => {
    const { service, ghn } = createService({ mapped: false });

    await expect(service.quote(REQUEST)).resolves.toEqual({ fee: 30_000, isFallback: true });

    expect(ghn.feeRequests).toEqual([]);
    expect(warn).toHaveBeenCalledExactlyOnceWith('shipping_fee_fallback ward 26740: ward is not mapped to GHN');
  });

  it('BR-SHP-02: an error that is not about GHN is not hidden by the fallback fee', async () => {
    const { service, mappings } = createService();
    vi.spyOn(mappings, 'findByWardCodes').mockRejectedValue(new Error('database is down'));

    await expect(service.quote(REQUEST)).rejects.toThrow('database is down');
  });
});
