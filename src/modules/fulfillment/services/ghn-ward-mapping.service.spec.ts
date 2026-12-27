import { beforeEach, describe, expect, it } from 'vitest';
import { InvalidInputError, NotFoundError, UnavailableError } from '#src/common/errors/business-errors.js';
import { GhnWardMappingService } from '#src/modules/fulfillment/services/ghn-ward-mapping.service.js';
import { FakeGhnClient } from '#src/modules/fulfillment/testing/fake-ghn-client.js';
import { InMemoryAdministrativeUnitRepository } from '#src/modules/fulfillment/testing/in-memory-administrative-unit.repository.js';
import { InMemoryGhnWardMappingRepository } from '#src/modules/fulfillment/testing/in-memory-ghn-ward-mapping.repository.js';

const TARGET = { ghnProvinceId: 10, ghnProvinceName: 'Hồ Chí Minh', ghnWardId: 101, ghnWardName: 'P. Sài Gòn' };

describe('GhnWardMappingService', () => {
  let ghn: FakeGhnClient;
  let mappings: InMemoryGhnWardMappingRepository;
  let service: GhnWardMappingService;

  beforeEach(() => {
    const units = new InMemoryAdministrativeUnitRepository(
      [{ code: '79', name: 'Thành phố Hồ Chí Minh', isActive: true }],
      [{ code: '26740', provinceCode: '79', name: 'Phường Sài Gòn', isActive: true }],
    );
    ghn = new FakeGhnClient();
    ghn.catalogue.push(
      { province: { id: 10, name: 'Hồ Chí Minh', aliases: [] }, wards: [{ id: 101, name: 'P. Sài Gòn', aliases: [] }] },
      { province: { id: 20, name: 'Đồng Nai', aliases: [] }, wards: [{ id: 201, name: 'Phường Biên Hòa', aliases: [] }] },
    );
    mappings = new InMemoryGhnWardMappingRepository();
    service = new GhnWardMappingService(units, mappings, ghn);
  });

  it('US-1004: reads the exact GHN names of the chosen ids', async () => {
    await expect(service.findTarget('26740', { ghnProvinceId: 10, ghnWardId: 101 })).resolves.toEqual(TARGET);
  });

  it.each([
    ['an unknown GHN province', 99, 101],
    ['a GHN ward of another province', 10, 201],
    ['an unknown GHN ward', 10, 999],
  ])('US-1004: %s is rejected as invalid_ghn_ward', async (_case, ghnProvinceId, ghnWardId) => {
    const error = await service.findTarget('26740', { ghnProvinceId, ghnWardId }).catch((reason: unknown) => reason);

    expect(error).toBeInstanceOf(InvalidInputError);
    expect(error).toMatchObject({ code: 'invalid_ghn_ward' });
  });

  it.each(['99999', '26740\0', 'abc'])('US-1004: ward code %j is not found, without asking GHN', async (wardCode) => {
    ghn.lookupFailures.push('unavailable');

    await expect(service.findTarget(wardCode, { ghnProvinceId: 10, ghnWardId: 101 })).rejects.toBeInstanceOf(NotFoundError);
    expect(ghn.lookupFailures).toHaveLength(1);
  });

  it.each(['unavailable', 'denied'] as const)('US-1004: GHN %s means the mapping cannot be checked (503)', async (failure) => {
    ghn.lookupFailures.push(failure);

    await expect(service.findTarget('26740', { ghnProvinceId: 10, ghnWardId: 101 })).rejects.toBeInstanceOf(UnavailableError);
  });

  it('US-1004: confirming records the Admin and returns the mapping it replaced', async () => {
    await expect(service.confirm('26740', TARGET, 'admin-1')).resolves.toBeNull();
    const next = { ...TARGET, ghnWardId: 102 };

    await expect(service.confirm('26740', next, 'admin-2')).resolves.toEqual({ wardCode: '26740', ...TARGET, verifiedById: 'admin-1' });
    expect(mappings.rows.get('26740')).toEqual({ wardCode: '26740', ...next, verifiedById: 'admin-2' });
  });
});
