import 'dotenv/config';
import { randomUUID } from 'node:crypto';
import { Client } from 'pg';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

/** Mỗi test chạy trong một giao dịch trên DB `_test` đã migrate rồi ROLLBACK, không để lại gì. */
describe('Shipment events migration (e2e)', () => {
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

  it('Mục 4.2: shipment_events keeps one row per shipment and dedup key, its source, and the retry schedule [TC-SHP-014]', async () => {
    expect(await columns('shipment_events')).toEqual([
      'id',
      'shipment_id',
      'source',
      'dedup_key',
      'ghn_status',
      'occurred_at',
      'raw_payload',
      'applied_at',
      'attempts',
      'next_attempt_at',
      'created_at',
      'updated_at',
    ]);
    const source = await db.query<{ value: string }>(
      `SELECT e.enumlabel AS value FROM pg_enum e JOIN pg_type t ON t.oid = e.enumtypid WHERE t.typname = 'ShipmentEventSource' ORDER BY e.enumsortorder`,
    );
    expect(source.rows.map((row) => row.value)).toEqual(['WEBHOOK', 'RECONCILIATION']);
    expect(await indexDefinition('shipment_events_shipment_id_dedup_key_key')).toMatch(/UNIQUE INDEX .*\(shipment_id, dedup_key\)$/);
    expect(await indexDefinition('shipment_events_pending_next_attempt_at_idx')).toMatch(/\(next_attempt_at\) WHERE \(applied_at IS NULL\)$/);
    expect(await columns('shipments')).toEqual(expect.arrayContaining(['poll_attempts', 'next_poll_at']));
    expect(await columns('orders')).toContain('delivered_at');

    // CHECK chạy trước khoá ngoại, nên không cần Vận đơn thật; Vận đơn lạ bị khoá ngoại chặn.
    const insert = (attempts: number) =>
      db.query(`SAVEPOINT s; INSERT INTO shipment_events (id, shipment_id, source, dedup_key, ghn_status, occurred_at, raw_payload, attempts, updated_at)
                VALUES ('${randomUUID()}', '${randomUUID()}', 'WEBHOOK', 'k', 'delivered', now(), '{}', ${attempts}, now())`);
    await expect(insert(-1)).rejects.toMatchObject({ code: '23514', constraint: 'shipment_events_attempts_ck' });
    await db.query('ROLLBACK TO SAVEPOINT s');
    await expect(insert(0)).rejects.toMatchObject({ code: '23503' });
  });
});
