import 'dotenv/config';
import { Client } from 'pg';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

/** Mỗi test chạy trong một giao dịch trên DB `_test` đã migrate rồi ROLLBACK, không để lại gì. */
describe('Staff order operations migration (e2e)', () => {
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

  const indexDefinition = async (name: string) =>
    (await db.query<{ indexdef: string }>(`SELECT indexdef FROM pg_indexes WHERE indexname = $1`, [name])).rows[0]?.indexdef;

  it('BR-ORD-11: returned-to-sender orders of a phone have a partial index; orders have the T13 and T14 columns [TC-SOPS-004]', async () => {
    expect(await indexDefinition('orders_returned_to_sender_contact_phone_idx')).toMatch(
      /\(contact_phone\) WHERE \(status = 'RETURNED_TO_SENDER'::"OrderStatus"\)$/,
    );
    expect(await indexDefinition('orders_status_delivered_at_idx')).toMatch(/\(status, delivered_at\)$/);
    const columns = await db.query<{ column_name: string; is_nullable: string }>(
      `SELECT column_name, is_nullable FROM information_schema.columns
       WHERE table_name = 'orders' AND column_name IN ('completed_at', 'goods_at_cancel') ORDER BY column_name`,
    );
    expect(columns.rows).toEqual([
      { column_name: 'completed_at', is_nullable: 'YES' },
      { column_name: 'goods_at_cancel', is_nullable: 'YES' },
    ]);
  });

  it('BR-ORD-11: counting the returned-to-sender orders of a phone can use the partial index alone [TC-SOPS-004]', async () => {
    // Bảng test nhỏ nên planner thích seq scan; bỏ index đầy đủ trong giao dịch (ROLLBACK) để chỉ còn partial index khớp SĐT.
    await db.query('SET LOCAL enable_seqscan = off');
    await db.query('DROP INDEX orders_contact_phone_idx');
    const plan = await db.query<{ 'QUERY PLAN': string }>(
      `EXPLAIN SELECT COUNT(*)::int AS count FROM orders
       WHERE contact_phone = $1 AND status = 'RETURNED_TO_SENDER' AND id <> $2::uuid`,
      ['0999000000', '3f8b5c1e-2d4a-4b6c-9e7f-1a2b3c4d5e6f'],
    );
    expect(plan.rows.map((row) => row['QUERY PLAN']).join()).toContain('orders_returned_to_sender_contact_phone_idx');
  });

  it('T14: only a cancelled order can say where its goods were [TC-SOPS-004]', async () => {
    const insert = (number: string, status: string) =>
      db.query(
        `INSERT INTO orders (id, order_number, status, contact_name, contact_phone, shipping_province_code, shipping_ward_code, shipping_address,
                             subtotal, shipping_fee, total, total_weight_grams, goods_at_cancel, updated_at)
         VALUES (gen_random_uuid(), $1, $2::"OrderStatus", 'n', '0999000000', '79', '26740', 'a', 1, 0, 1, 1, 'LOST_OR_DAMAGED', now())`,
        [number, status],
      );
    await insert('E2SOM-1', 'CANCELLED');
    await expect(insert('E2SOM-2', 'SHIPPING')).rejects.toMatchObject({ code: '23514', constraint: 'orders_goods_at_cancel_ck' });
  });
});
