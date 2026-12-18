import 'dotenv/config';
import { readFile } from 'node:fs/promises';
import { Client } from 'pg';
import { expect, it } from 'vitest';

const MIGRATION = 'prisma/migrations/20261218100000_product_offerings/migration.sql';

/**
 * Không thể phát lại cả chuỗi migration trong một schema riêng (migration 20261122190000 ghi cứng `public`), nên test chạy
 * trong một giao dịch trên DB `_test`: lùi `products` / `product_images` về dạng trước migration, thêm Sản phẩm kiểu cũ,
 * chạy `migration.sql` rồi ROLLBACK, không để lại gì. E2E chạy tuần tự (`fileParallelism: false`) nên khoá bảng không tranh với spec khác.
 */
it('BR-CAT-20: the offerings migration turns ready-to-wear on and bespoke off for existing products and keeps status and images [TC-OFFER-012]', async () => {
  const db = new Client({ connectionString: process.env.DATABASE_URL });
  await db.connect();
  const id = (n: number) => `00000000-0000-0000-0000-0000000000${String(n).padStart(2, '0')}`;
  try {
    await db.query('BEGIN');
    await db.query(`ALTER TABLE products DROP COLUMN ready_to_wear_enabled, DROP COLUMN bespoke_enabled, DROP COLUMN bespoke_price_from`);
    await db.query(`DROP INDEX product_images_one_primary_shared`);

    await db.query(`INSERT INTO categories (id, name, slug, updated_at) VALUES ($1, 'OfferingsMig cat', 'offerings-mig-cat', now())`, [id(90)]);
    await db.query(`INSERT INTO colors (id, code, name, hex, updated_at) VALUES ($1, 'OFFMIG', 'OffMig', '#000000', now())`, [id(80)]);
    const statuses = ['DRAFT', 'ACTIVE', 'ARCHIVED'];
    for (const [index, status] of statuses.entries()) {
      await db.query(
        `INSERT INTO products (id, category_id, name, slug, weight_grams, status, updated_at)
         VALUES ($1, $2, $3, $4, 300, $5::"ProductStatus", now())`,
        [id(index), id(90), `OfferingsMig ${index}`, `offerings-mig-${index}`, status],
      );
      await db.query(`INSERT INTO product_images (id, product_id, color_id, storage_key, is_primary) VALUES ($1, $2, $3, $4, true)`, [
        id(index + 10),
        id(index),
        id(80),
        `products/${id(index)}/img`,
      ]);
    }

    await db.query(await readFile(MIGRATION, 'utf8'));

    const { rows } = await db.query(
      `SELECT p.status, p.weight_grams, p.ready_to_wear_enabled, p.bespoke_enabled, p.bespoke_price_from, count(i.id)::int AS images
       FROM products p LEFT JOIN product_images i ON i.product_id = p.id WHERE p.category_id = $1 GROUP BY p.id ORDER BY p.id`,
      [id(90)],
    );
    expect(rows).toEqual(
      statuses.map((status) => ({
        status,
        weight_grams: 300,
        ready_to_wear_enabled: true,
        bespoke_enabled: false,
        bespoke_price_from: null,
        images: 1,
      })),
    );

    // Ràng buộc mới: Giá từ > 0, cân nặng nullable nhưng > 0 khi có, một ảnh chính chung mỗi Sản phẩm.
    // Mỗi lệnh dự kiến lỗi chạy trong savepoint để giao dịch còn dùng được.
    const rejected = async (sql: string, params: unknown[]) => {
      await db.query('SAVEPOINT probe');
      try {
        await db.query(sql, params);
      } catch (error) {
        await db.query('ROLLBACK TO SAVEPOINT probe');
        return error;
      }
      throw new Error(`Expected the statement to fail: ${sql}`);
    };
    expect(await rejected(`UPDATE products SET bespoke_price_from = 0 WHERE id = $1`, [id(0)])).toMatchObject({ code: '23514' });
    expect(await rejected(`UPDATE products SET weight_grams = 0 WHERE id = $1`, [id(0)])).toMatchObject({ code: '23514' });
    await db.query(`UPDATE products SET weight_grams = NULL, bespoke_price_from = 1 WHERE id = $1`, [id(0)]);
    const insertShared = `INSERT INTO product_images (id, product_id, color_id, storage_key, is_primary) VALUES ($1, $2, NULL, $3, true)`;
    await db.query(insertShared, [id(20), id(0), `products/${id(0)}/s1`]);
    expect(await rejected(insertShared, [id(21), id(0), `products/${id(0)}/s2`])).toMatchObject({ code: '23505' });
  } finally {
    await db.query('ROLLBACK');
    await db.end();
  }
});
