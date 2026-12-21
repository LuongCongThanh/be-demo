import { Prisma } from '#src/generated/prisma/client.js';
import type { VariantCardSearch } from '#src/modules/catalog/models/variant-card.model.js';

/**
 * SQL tìm Biến thể cho màn Tồn kho (ADR 0035). Prisma không gọi được `unaccent`, nên lọc + sắp + phân trang bằng raw
 * SQL rồi adapter đọc lại các dòng theo id.
 *
 * - `q`: chuỗi con của SKU hoặc tên Sản phẩm, không phân biệt hoa thường và dấu (cùng cách `product-search.query.ts`).
 * - `variantIds`: chỉ trong tập này (Biến thể dưới ngưỡng do `inventory` tính).
 * - Mọi trạng thái Biến thể và Sản phẩm; sắp `sku` tăng dần, tie-breaker `id`.
 */
export function variantDirectorySql({ q, variantIds }: Omit<VariantCardSearch, 'page' | 'limit'>) {
  const conditions: Prisma.Sql[] = [];
  if (variantIds) conditions.push(Prisma.sql`v.id = ANY(${variantIds}::uuid[])`);
  if (q) {
    const term = escapeLike(q);
    conditions.push(
      Prisma.sql`(unaccent(lower(v.sku)) LIKE '%' || unaccent(lower(${term})) || '%' OR unaccent(lower(p.name)) LIKE '%' || unaccent(lower(${term})) || '%')`,
    );
  }
  const where = conditions.length ? Prisma.sql`WHERE ${Prisma.join(conditions, ' AND ')}` : Prisma.empty;
  const from = Prisma.sql`FROM product_variants v JOIN products p ON p.id = v.product_id ${where}`;

  return {
    page: (skip: number, take: number) => Prisma.sql`SELECT v.id ${from} ORDER BY v.sku ASC, v.id ASC LIMIT ${take} OFFSET ${skip}`,
    count: Prisma.sql`SELECT COUNT(*)::int AS total ${from}`,
  };
}

// `%` và `_` trong từ khoá là ký tự thường, không phải wildcard.
function escapeLike(value: string): string {
  return value.replace(/[\\%_]/g, (c) => `\\${c}`);
}
