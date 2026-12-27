import 'dotenv/config';
import { randomUUID } from 'node:crypto';
import { Client } from 'pg';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

/** Chạy trong một giao dịch trên DB `_test` đã migrate rồi ROLLBACK, không để lại gì. */
describe('GHN ward mappings migration (e2e)', () => {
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

  const insert = async (wardCode: string, ghnWardId: number, verifiedBy: string | null = null) => {
    await db.query('SAVEPOINT s');
    try {
      await db.query(
        `INSERT INTO ghn_ward_mappings (ward_code, ghn_province_id, ghn_province_name, ghn_ward_id, ghn_ward_name, verified_by, updated_at)
         VALUES ($1, 1, 'Hồ Chí Minh', $2, 'Phường A', $3, now())`,
        [wardCode, ghnWardId, verifiedBy],
      );
    } catch (error) {
      await db.query('ROLLBACK TO SAVEPOINT s');
      throw error;
    }
  };

  it('US-1004: ghn_ward_mappings holds one GHN ward per ward, without a district, and who confirmed it [TC-SHP-033]', async () => {
    const columns = await db.query<{ column_name: string; is_nullable: string }>(
      `SELECT column_name, is_nullable FROM information_schema.columns WHERE table_name = 'ghn_ward_mappings' ORDER BY ordinal_position`,
    );
    expect(columns.rows.map((row) => row.column_name)).toEqual([
      'ward_code',
      'ghn_province_id',
      'ghn_province_name',
      'ghn_ward_id',
      'ghn_ward_name',
      'verified_by',
      'created_at',
      'updated_at',
    ]);
    expect(columns.rows.filter((row) => row.is_nullable === 'YES').map((row) => row.column_name)).toEqual(['verified_by']);

    await db.query('DELETE FROM ghn_ward_mappings WHERE ward_code = $1', ['26740']);
    await expect(insert('26740', 0)).rejects.toMatchObject({ code: '23514', constraint: 'ghn_ward_mappings_ghn_ids_ck' });
    await expect(insert('99999', 1)).rejects.toMatchObject({ code: '23503', constraint: 'ghn_ward_mappings_ward_code_fkey' });
    await expect(insert('26740', 1, randomUUID())).rejects.toMatchObject({ code: '23503', constraint: 'ghn_ward_mappings_verified_by_fkey' });
    await insert('26740', 1);
    await expect(insert('26740', 2)).rejects.toMatchObject({ code: '23505' });
  });
});
