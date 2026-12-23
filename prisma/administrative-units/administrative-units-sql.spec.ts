import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { administrativeUnitsSql, fromUpstream, latestDataMigration, readAdministrativeUnits } from './administrative-units-sql.js';

describe('Administrative units data (BR-ORD-04)', () => {
  const data = readAdministrativeUnits();
  const wards = data.provinces.flatMap((province) => province.wards);

  it('BR-ORD-04: holds the 34 provinces and 3,321 wards in force since 07/2025, each code once', () => {
    expect(data.provinces).toHaveLength(34);
    expect(new Set(data.provinces.map(({ code }) => code)).size).toBe(34);
    expect(wards).toHaveLength(3321);
    expect(new Set(wards.map(({ code }) => code)).size).toBe(3321);
  });

  it('BR-ORD-04: codes keep their leading zeros and names start with a capitalised unit type', () => {
    expect(data.provinces.filter(({ code }) => !/^\d{2}$/.test(code))).toEqual([]);
    expect(data.provinces.filter(({ name }) => !/^(Thành phố|Tỉnh) \S/.test(name))).toEqual([]);
    expect(wards.filter(({ code }) => !/^\d{5}$/.test(code))).toEqual([]);
    expect(wards.filter(({ name }) => !/^(Phường|Xã|Đặc khu) \S/.test(name))).toEqual([]);
  });

  it('BR-ORD-04: has the codes the test fixtures use (79, 26740) and not the ward code dropped in 07/2025 (26734)', () => {
    const hoChiMinh = data.provinces.find(({ code }) => code === '79');
    expect(hoChiMinh?.name).toBe('Thành phố Hồ Chí Minh');
    expect(hoChiMinh?.wards).toContainEqual({ code: '26740', name: 'Phường Sài Gòn' });
    expect(wards.map(({ code }) => code)).not.toContain('26734');
  });

  it('BR-ORD-04: the newest data migration is the SQL generated from the data file', () => {
    expect(readFileSync(latestDataMigration(), 'utf8')).toBe(administrativeUnitsSql(data));
  });
});

describe('administrativeUnitsSql', () => {
  it('BR-ORD-04: escapes a quote in a name', () => {
    const sql = administrativeUnitsSql({
      source: 'test',
      version: 'v0',
      commit: 'abc',
      retrievedAt: '2026-12-24',
      provinces: [{ code: '66', name: 'Tỉnh Đắk Lắk', wards: [{ code: '24133', name: "Xã Cư M'gar" }] }],
    });
    expect(sql).toContain("('24133', '66', 'Xã Cư M''gar')");
  });
});

describe('fromUpstream', () => {
  it('BR-ORD-04: keeps code and full name only, sorted by code, with the unit type capitalised', () => {
    const provinces = fromUpstream([
      {
        Code: '20',
        FullName: 'Tỉnh Lạng Sơn',
        Wards: [
          { Code: '06325', FullName: 'xã Bắc Sơn' },
          { Code: '05977', FullName: 'Phường Đông Kinh' },
        ],
      },
      { Code: '01', FullName: 'Thành phố Hà Nội', Wards: [{ Code: '00004', FullName: 'Phường Ba Đình' }] },
    ]);
    expect(provinces).toEqual([
      { code: '01', name: 'Thành phố Hà Nội', wards: [{ code: '00004', name: 'Phường Ba Đình' }] },
      {
        code: '20',
        name: 'Tỉnh Lạng Sơn',
        wards: [
          { code: '05977', name: 'Phường Đông Kinh' },
          { code: '06325', name: 'Xã Bắc Sơn' },
        ],
      },
    ]);
  });
});
