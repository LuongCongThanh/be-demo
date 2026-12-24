import 'dotenv/config';
import { randomUUID } from 'node:crypto';
import { Client } from 'pg';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

/** Mỗi test chạy trong một giao dịch trên DB `_test` đã migrate rồi ROLLBACK, không để lại gì. */
describe('Order flags and shipments migration (e2e)', () => {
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

  const columns = async (table: string) =>
    (
      await db.query<{ column_name: string }>(`SELECT column_name FROM information_schema.columns WHERE table_name = $1 ORDER BY ordinal_position`, [
        table,
      ])
    ).rows.map((row) => row.column_name);

  const indexDefinition = async (name: string) =>
    (await db.query<{ indexdef: string }>(`SELECT indexdef FROM pg_indexes WHERE indexname = $1`, [name])).rows[0]?.indexdef;

  const enumValues = async (name: string) =>
    (
      await db.query<{ value: string }>(
        `SELECT e.enumlabel AS value FROM pg_enum e JOIN pg_type t ON t.oid = e.enumtypid WHERE t.typname = $1 ORDER BY e.enumsortorder`,
        [name],
      )
    ).rows.map((row) => row.value);

  it('BR-SHP-05: order_flags keeps the flag type, details and who resolved it, with an index of open flags [TC-SHP-001]', async () => {
    expect(await columns('order_flags')).toEqual(['id', 'order_id', 'type', 'details', 'resolved_at', 'resolved_by', 'created_at', 'updated_at']);
    expect(await enumValues('OrderFlagType')).toEqual([
      'SHIPPING_FEE_FALLBACK',
      'AMOUNT_MISMATCH',
      'UNEXPECTED_PAYMENT',
      'SHIPMENT_CREATION_FAILED',
      'SHIPMENT_EXCEPTION',
    ]);
    expect(await indexDefinition('order_flags_open_created_at_idx')).toMatch(/\(created_at\) WHERE \(resolved_at IS NULL\)$/);
  });

  it('BR-SHP-05: one shipment per order and one per GHN code; money is never negative and a created shipment has its GHN code [TC-SHP-002]', async () => {
    expect(await indexDefinition('shipments_order_id_key')).toMatch(/UNIQUE INDEX .*\(order_id\)$/);
    expect(await indexDefinition('shipments_ghn_order_code_key')).toMatch(/UNIQUE INDEX .*\(ghn_order_code\)$/);
    expect(await enumValues('ShipmentStatus')).toEqual([
      'CREATING',
      'CREATION_UNKNOWN',
      'CREATED',
      'CREATION_FAILED',
      'PICKED',
      'DELIVERING',
      'DELIVERED',
      'RETURNING',
      'RETURNED',
      'EXCEPTION',
      'CANCELLED',
    ]);

    // CHECK chạy trước khoá ngoại (trigger cuối câu lệnh), nên không cần đơn thật.
    const insert = (values: string) =>
      db.query(`SAVEPOINT s; INSERT INTO shipments (id, order_id, status, ghn_order_code, cod_amount, carrier_fee, updated_at)
                VALUES ('${randomUUID()}', '${randomUUID()}', ${values}, now())`);
    const rejected = async (values: string, constraint: string) => {
      await expect(insert(values)).rejects.toMatchObject({ code: '23514', constraint });
      await db.query('ROLLBACK TO SAVEPOINT s');
    };
    await rejected(`'CREATING', NULL, -1, NULL`, 'shipments_cod_amount_ck');
    await rejected(`'CREATING', NULL, 0, -1`, 'shipments_carrier_fee_ck');
    await rejected(`'CREATED', NULL, 0, NULL`, 'shipments_ghn_order_code_ck');
    await expect(insert(`'CREATION_FAILED', NULL, 0, NULL`)).rejects.toMatchObject({ code: '23503' });
  });
});
