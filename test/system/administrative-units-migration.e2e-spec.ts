import 'dotenv/config';
import { readFile } from 'node:fs/promises';
import { Client } from 'pg';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { latestDataMigration, readAdministrativeUnits } from '../../prisma/administrative-units/administrative-units-sql.js';

/** Mỗi test chạy trong một giao dịch trên DB `_test` đã migrate rồi ROLLBACK, không để lại gì. */
describe('Administrative units migration (e2e)', () => {
  let db: Client;

  beforeEach(async () => {
    db = new Client({ connectionString: process.env.DATABASE_URL });
    await db.connect();
    await db.query('BEGIN');
  });

  afterEach(async () => {
    await db.query('ROLLBACK');
    await db.end();
  });

  const counts = async () =>
    (
      await db.query<{ provinces: number; wards: number; inactive: number }>(
        `SELECT (SELECT count(*)::int FROM provinces) AS provinces, (SELECT count(*)::int FROM wards) AS wards,
                (SELECT count(*)::int FROM wards WHERE NOT is_active) + (SELECT count(*)::int FROM provinces WHERE NOT is_active) AS inactive`,
      )
    ).rows[0];

  it('BR-ORD-04: a ward cannot name a province that does not exist [TC-ADM-001]', async () => {
    const insert = db.query(`INSERT INTO wards (code, province_code, name, updated_at) VALUES ('99999', '99', 'Xã Thử', now())`);
    await expect(insert).rejects.toMatchObject({ code: '23503', constraint: 'wards_province_code_fkey' });
  });

  it('BR-ORD-04: running the data migration again adds no row, restores changed units and deactivates dropped ones without deleting them [TC-ADM-002]', async () => {
    const migration = await readFile(latestDataMigration(), 'utf8');
    const units = readAdministrativeUnits().provinces;
    const provinces = units.length;
    const wards = units.flatMap((province) => province.wards).length;
    expect(await counts()).toEqual({ provinces, wards, inactive: 0 });

    await db.query(`UPDATE wards SET updated_at = '2026-01-01T00:00:00Z' WHERE code IN ('26740', '00004')`);
    await db.query(`UPDATE wards SET name = 'Tên cũ', province_code = '01', is_active = false WHERE code = '26740'`);
    await db.query(`INSERT INTO provinces (code, name, updated_at) VALUES ('99', 'Tỉnh Đã Bỏ', now())`);
    await db.query(`INSERT INTO wards (code, province_code, name, updated_at) VALUES ('99999', '99', 'Xã Đã Bỏ', now())`);

    await db.query(migration);

    expect(await counts()).toEqual({ provinces: provinces + 1, wards: wards + 1, inactive: 2 });
    const { rows } = await db.query(
      `SELECT code, province_code, name, is_active, updated_at = '2026-01-01T00:00:00Z' AS untouched
       FROM wards WHERE code IN ('00004', '26740', '99999') ORDER BY code`,
    );
    expect(rows).toEqual([
      { code: '00004', province_code: '01', name: 'Phường Ba Đình', is_active: true, untouched: true },
      { code: '26740', province_code: '79', name: 'Phường Sài Gòn', is_active: true, untouched: false },
      { code: '99999', province_code: '99', name: 'Xã Đã Bỏ', is_active: false, untouched: false },
    ]);
  });
});
