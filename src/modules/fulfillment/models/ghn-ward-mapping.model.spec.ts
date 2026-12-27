import { describe, expect, it } from 'vitest';
import { findSameProvince, findSameUnit, ghnWardSyncLines, type GhnUnit } from '#src/modules/fulfillment/models/ghn-ward-mapping.model.js';

const unit = (id: number, name: string, aliases: string[] = []): GhnUnit => ({ id, name, aliases });

describe('findSameUnit', () => {
  const units = [unit(1, 'Phường Hoà Hưng'), unit(2, 'Xã Hòa Hưng'), unit(3, 'Vũng Tàu', ['phường vũng tàu', 'vung tau']), unit(4, "Xã Ea H'Leo")];

  it.each([
    ['the same name', 'Phường Hoà Hưng', 1],
    ['another position of the tone mark', 'Phường Hòa Hưng', 1],
    ['another case, spacing and Unicode form', '  phường  HOÀ hưng '.normalize('NFD'), 1],
    ['the other unit type with the same base name', 'Xã Hoà Hưng', 2],
    ['a typographic apostrophe', 'Xã Ea H’Leo', 4],
    ['a full name GHN lists as a variant', 'Phường Vũng Tàu', 3],
  ])('US-1004: matches %s', (_case, name, id) => {
    expect(findSameUnit(name, units)?.id).toBe(id);
  });

  it.each([
    ['a name GHN does not have', 'Phường Sài Gòn'],
    ['a name differing only by its tone', 'Phường Hoá Hưng'],
    ['a name differing only by a vowel mark', 'Phường Hoà Hung'],
  ])('US-1004: does not match %s', (_case, name) => {
    expect(findSameUnit(name, units)).toBeNull();
  });

  it('US-1004: two GHN units with the name, or two with the variant, are left to the Admin', () => {
    expect(findSameUnit('Phường A', [unit(1, 'Phường A'), unit(2, 'phường a')])).toBeNull();
    expect(findSameUnit('Phường A', [unit(1, 'A1', ['phường a']), unit(2, 'A2', ['phường a'])])).toBeNull();
  });

  it('US-1004: the canonical name wins over a variant of another unit', () => {
    expect(findSameUnit('Phường A', [unit(1, 'Phường B', ['phường a']), unit(2, 'Phường A')])?.id).toBe(2);
  });
});

describe('findSameProvince', () => {
  it.each([
    ['Thành phố Hồ Chí Minh', 10],
    ['Tỉnh Đồng Nai', 11],
  ])('US-1004: %s matches the GHN province written without its type', (name, id) => {
    expect(findSameProvince(name, [unit(10, 'Hồ Chí Minh'), unit(11, 'Đồng Nai')])?.id).toBe(id);
  });
});

describe('ghnWardSyncLines', () => {
  it('US-1004: lists the unmatched wards with the unused GHN wards of the province, so the Admin has the ids', () => {
    const lines = ghnWardSyncLines({
      created: 2,
      updated: 1,
      unchanged: 3,
      keptVerified: 1,
      unmatched: [
        {
          province: { code: '79', name: 'Thành phố Hồ Chí Minh' },
          ghnProvince: unit(10, 'Hồ Chí Minh'),
          wards: [{ code: '26740', name: 'Phường Sài Gòn' }],
          unusedGhnWards: [unit(5, 'Phường Bến Nghé')],
        },
        {
          province: { code: '75', name: 'Tỉnh Đồng Nai' },
          ghnProvince: null,
          wards: [{ code: '26041', name: 'Phường Biên Hòa' }],
          unusedGhnWards: [],
        },
      ],
    });

    expect(lines).toEqual([
      'GHN ward sync: 2 created, 1 updated, 3 unchanged, 1 confirmed by the Admin kept, 2 unmatched',
      'Thành phố Hồ Chí Minh (79) = GHN province 10 Hồ Chí Minh: 1 unmatched',
      '  26740 Phường Sài Gòn',
      '  unused GHN wards: 5 Phường Bến Nghé',
      'Tỉnh Đồng Nai (75): not in the GHN catalogue, 1 unmatched',
      '  26041 Phường Biên Hòa',
    ]);
  });
});
