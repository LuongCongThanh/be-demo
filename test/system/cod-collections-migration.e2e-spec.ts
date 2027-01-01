import 'dotenv/config';
import { readFile } from 'node:fs/promises';
import { Client } from 'pg';
import { expect, it } from 'vitest';

const MIGRATION = 'prisma/migrations/20261223110000_cod_collections/migration.sql';

/** Trạng thái đơn → khoản thu mà backfill phải tạo (business/05 §1: COMPLETED, CANCELLED, RETURNED_TO_SENDER là trạng thái cuối). */
const COD_CASES = [
  { status: 'PLACED', expected: 'PENDING' },
  { status: 'CONFIRMED', expected: 'PENDING' },
  { status: 'PACKING', expected: 'PENDING' },
  { status: 'SHIPPING', expected: 'PENDING' },
  { status: 'DELIVERED', expected: 'PENDING' },
  { status: 'CANCELLED', expected: 'CANCELLED' },
  { status: 'COMPLETED', expected: null },
  { status: 'RETURNED_TO_SENDER', expected: null },
] as const;
const ONLINE_STATUSES = ['PENDING_PAYMENT', 'PLACED', 'CANCELLED'] as const;

/**
 * Như `product-offerings-migration.e2e-spec.ts`: trong một giao dịch trên DB `_test`, lùi về trước migration (bỏ bảng và
 * enum), thêm đơn mỗi trạng thái, chạy `migration.sql` rồi ROLLBACK, không để lại gì. E2E chạy tuần tự nên khoá bảng
 * không tranh với spec khác.
 */
it('BR-SHP-07 AC05: the migration backfills PENDING for open COD orders, CANCELLED for cancelled ones, and nothing for online or other final orders [TC-COD-008]', async () => {
  const db = new Client({ connectionString: process.env.DATABASE_URL });
  await db.connect();
  const id = (n: number) => `00000000-0000-0000-0126-0000000000${String(n).padStart(2, '0')}`;
  const insertOrder = (n: number, method: 'COD' | 'ONLINE', status: string, total: number) =>
    db.query(
      `INSERT INTO orders (id, order_number, status, payment_method, contact_name, contact_phone, shipping_province_code,
         shipping_ward_code, shipping_address, subtotal, shipping_fee, total, total_weight_grams, updated_at)
       VALUES ($1, $2, $3::"OrderStatus", $4::"PaymentMethod", 'CodMig', '0999127000', '79', '26740', '1 Le Loi', $5, 0, $5, 100, now())`,
      [id(n), `CODMIG-${n}`, status, method, total],
    );
  try {
    await db.query('BEGIN');
    // `refunds` ra đời sau migration này (Ticket 34) và trỏ tới `cod_collections`.
    await db.query('ALTER TABLE refunds DROP CONSTRAINT refunds_cod_collection_id_fkey');
    await db.query('DROP TABLE cod_collections');
    await db.query('DROP TYPE "CodCollectionStatus"');
    for (const [n, { status }] of COD_CASES.entries()) await insertOrder(n, 'COD', status, 100_000 + n);
    for (const [n, status] of ONLINE_STATUSES.entries()) await insertOrder(50 + n, 'ONLINE', status, 200_000 + n);

    await db.query(await readFile(MIGRATION, 'utf8'));

    const { rows } = await db.query<{ order_id: string; status: string; amount: string; collected_at: Date | null }>(
      `SELECT order_id, status::text AS status, amount::text AS amount, collected_at FROM cod_collections
       WHERE order_id = ANY($1::uuid[]) ORDER BY order_id`,
      [[...[...COD_CASES.keys()].map(id), ...[...ONLINE_STATUSES.keys()].map((n) => id(50 + n))]],
    );
    const expected = COD_CASES.flatMap(({ expected: status }, n) =>
      status ? [{ order_id: id(n), status, amount: String(100_000 + n), collected_at: null }] : [],
    );
    expect(rows).toEqual(expected);
  } finally {
    await db.query('ROLLBACK');
    await db.end();
  }
});
