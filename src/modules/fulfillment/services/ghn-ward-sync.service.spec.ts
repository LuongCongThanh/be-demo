import { beforeEach, describe, expect, it } from 'vitest';
import { UnavailableError } from '#src/common/errors/business-errors.js';
import { GhnWardSyncService } from '#src/modules/fulfillment/services/ghn-ward-sync.service.js';
import { FakeGhnClient } from '#src/modules/fulfillment/testing/fake-ghn-client.js';
import { InMemoryAdministrativeUnitRepository } from '#src/modules/fulfillment/testing/in-memory-administrative-unit.repository.js';
import { InMemoryGhnWardMappingRepository } from '#src/modules/fulfillment/testing/in-memory-ghn-ward-mapping.repository.js';

const SAI_GON = { ghnProvinceId: 10, ghnProvinceName: 'Hồ Chí Minh', ghnWardId: 101, ghnWardName: 'Phường Sài Gòn' };

describe('GhnWardSyncService', () => {
  let ghn: FakeGhnClient;
  let mappings: InMemoryGhnWardMappingRepository;
  let service: GhnWardSyncService;

  beforeEach(() => {
    const units = new InMemoryAdministrativeUnitRepository(
      [
        { code: '79', name: 'Thành phố Hồ Chí Minh', isActive: true },
        { code: '75', name: 'Tỉnh Đồng Nai', isActive: true },
      ],
      [
        { code: '26740', provinceCode: '79', name: 'Phường Sài Gòn', isActive: true },
        { code: '26743', provinceCode: '79', name: 'Phường Bến Thành', isActive: true },
        { code: '26041', provinceCode: '75', name: 'Phường Biên Hòa', isActive: true },
      ],
    );
    ghn = new FakeGhnClient();
    ghn.catalogue.push({
      province: { id: 10, name: 'Hồ Chí Minh', aliases: [] },
      wards: [
        { id: 101, name: 'Phường Sài Gòn', aliases: [] },
        { id: 102, name: 'Phường Chợ Bến Thành', aliases: [] },
      ],
    });
    mappings = new InMemoryGhnWardMappingRepository();
    service = new GhnWardSyncService(units, mappings, ghn);
  });

  it('US-1004: maps wards by name and reports the others with the GHN wards nobody uses', async () => {
    const report = await service.sync();

    expect([...mappings.rows.values()]).toEqual([{ wardCode: '26740', ...SAI_GON, verifiedById: null }]);
    expect(report).toEqual({
      created: 1,
      updated: 0,
      unchanged: 0,
      keptVerified: 0,
      unmatched: [
        {
          province: { code: '79', name: 'Thành phố Hồ Chí Minh' },
          ghnProvince: { id: 10, name: 'Hồ Chí Minh', aliases: [] },
          wards: [{ code: '26743', name: 'Phường Bến Thành' }],
          unusedGhnWards: [{ id: 102, name: 'Phường Chợ Bến Thành', aliases: [] }],
        },
        {
          province: { code: '75', name: 'Tỉnh Đồng Nai' },
          ghnProvince: null,
          wards: [{ code: '26041', name: 'Phường Biên Hòa' }],
          unusedGhnWards: [],
        },
      ],
    });
  });

  it('US-1004: a second run changes nothing, and follows GHN when it renumbers a ward', async () => {
    await service.sync();
    expect(await service.sync()).toMatchObject({ created: 0, updated: 0, unchanged: 1 });

    ghn.catalogue[0].wards[0] = { id: 201, name: 'Phường Sài Gòn', aliases: [] };
    expect(await service.sync()).toMatchObject({ created: 0, updated: 1, unchanged: 0 });
    expect(mappings.rows.get('26740')).toEqual({ wardCode: '26740', ...SAI_GON, ghnWardId: 201, verifiedById: null });
  });

  it('US-1004: a mapping confirmed by the Admin is kept and its GHN ward counts as used', async () => {
    const confirmed = { wardCode: '26743', ...SAI_GON, ghnWardId: 102, ghnWardName: 'Phường Chợ Bến Thành', verifiedById: 'admin-1' };
    mappings.rows.set('26743', confirmed);
    mappings.rows.set('26740', { wardCode: '26740', ...SAI_GON, ghnWardId: 999, verifiedById: 'admin-1' });

    const report = await service.sync();

    expect(report).toMatchObject({ created: 0, updated: 0, keptVerified: 2 });
    expect(report.unmatched.map(({ province }) => province.code)).toEqual(['75']);
    expect(mappings.rows.get('26743')).toEqual(confirmed);
    expect(mappings.rows.get('26740')?.ghnWardId).toBe(999);
  });

  it('US-1004: an automatic mapping whose name GHN dropped is kept but reported', async () => {
    await service.sync();
    ghn.catalogue[0].wards.shift();

    const report = await service.sync();

    expect(report.unmatched[0].wards.map(({ code }) => code)).toEqual(['26740', '26743']);
    expect(mappings.rows.has('26740')).toBe(true);
  });

  it('US-1004: stops when GHN does not answer or lists no province', async () => {
    ghn.lookupFailures.push('unavailable');
    await expect(service.sync()).rejects.toBeInstanceOf(UnavailableError);

    ghn.catalogue.length = 0;
    await expect(service.sync()).rejects.toThrow('GHN returned no province');
    expect(mappings.rows.size).toBe(0);
  });
});
