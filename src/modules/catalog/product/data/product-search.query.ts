import { Prisma } from '#src/generated/prisma/client.js';
import type { ProductSearch } from '#src/modules/catalog/product/models/product-search.js';
import type { Gender } from '#src/modules/catalog/product/models/product.model.js';
import { readyToWearPricesSql } from '#src/modules/catalog/product/data/ready-to-wear-prices.query.js';

/**
 * SQL cho danh sách storefront. Prisma không sắp theo MIN() của quan hệ và
 * không gọi được `unaccent`, nên lọc + sắp + phân trang bằng raw SQL rồi
 * adapter đọc lại các dòng theo id.
 *
 * - Sản phẩm ACTIVE có giá: giá Hàng có sẵn (`readyToWearPricesSql`), không có thì Giá từ khi bật May đo (BR-CAT-27).
 *   Giá danh sách đó dùng để lọc, sắp (US-102 AC3, AC6) và trả ở `minPrice`, `maxPrice` (ticket 122 Q1).
 * - `onSale`, `discount_desc`: theo Biến thể đang bán của Hàng có sẵn; Sản phẩm chỉ May đo không giảm giá.
 * - Lọc size/màu: ít nhất MỘT Biến thể ACTIVE của chính Sản phẩm (bật Hàng có sẵn) thoả cả hai cùng lúc; size/màu đã ẩn
 *   không lọc ra gì. Sản phẩm chỉ May đo và Bộ vest không có Biến thể riêng nên bị loại (BR-CAT-27, ticket 122 Q2).
 * - Danh mục: gồm cả các danh mục con, cháu.
 * - Giới tính: MEN/WOMEN gộp cả UNISEX; KIDS thì không (BR-CAT-14).
 * - Tìm kiếm: chuỗi con của tên, không phân biệt hoa thường và dấu (BR-CAT-13).
 */
export function productSearchSql({ categoryId, gender, q, size, color, minPrice, maxPrice, onSale, sort = 'newest' }: ProductSearch, at: Date) {
  const listPrice = Prisma.sql`COALESCE(r.min_price, p.bespoke_price_from)`;
  const conditions: Prisma.Sql[] = [
    Prisma.sql`p.status = 'ACTIVE'`,
    Prisma.sql`(r.product_id IS NOT NULL OR (p.bespoke_enabled AND p.bespoke_price_from IS NOT NULL))`,
  ];
  if (categoryId) {
    conditions.push(Prisma.sql`p.category_id IN (
      WITH RECURSIVE tree AS (
        SELECT id FROM categories WHERE id = ${categoryId}::uuid AND is_visible
        UNION
        SELECT c.id FROM categories c JOIN tree ON c.parent_id = tree.id WHERE c.is_visible
      )
      SELECT id FROM tree
    )`);
  }
  if (gender?.length) {
    conditions.push(Prisma.sql`p.gender IN (${Prisma.join(withUnisex(gender).map((g) => Prisma.sql`${g}::"Gender"`))})`);
  }
  if (q) {
    conditions.push(Prisma.sql`unaccent(lower(p.name)) LIKE '%' || unaccent(lower(${escapeLike(q)})) || '%'`);
  }
  if (size?.length || color?.length) {
    conditions.push(Prisma.sql`p.ready_to_wear_enabled AND EXISTS (
      SELECT 1 FROM product_variants fv
      JOIN sizes s ON s.id = fv.size_id
      JOIN colors c ON c.id = fv.color_id
      WHERE fv.product_id = p.id AND fv.status = 'ACTIVE'
      ${size?.length ? Prisma.sql`AND s.code IN (${Prisma.join(size)}) AND NOT s.is_hidden` : Prisma.empty}
      ${color?.length ? Prisma.sql`AND c.code IN (${Prisma.join(color)}) AND NOT c.is_hidden` : Prisma.empty}
    )`);
  }
  if (minPrice !== undefined) conditions.push(Prisma.sql`${listPrice} >= ${minPrice}`);
  if (maxPrice !== undefined) conditions.push(Prisma.sql`${listPrice} <= ${maxPrice}`);
  if (onSale) conditions.push(Prisma.sql`r.sale_count > 0`);

  const priced = Prisma.sql`
    WITH ${readyToWearPricesSql(at)}
    SELECT p.id, p.created_at,
      ${listPrice} AS min_price,
      COALESCE(r.max_price, p.bespoke_price_from) AS max_price,
      COALESCE(r.min_regular_price, p.bespoke_price_from) AS min_regular_price,
      COALESCE(r.max_discount_percent, 0) AS max_discount_percent,
      r.min_price AS rtw_min_price, r.max_price AS rtw_max_price, r.stock_groups
    FROM products p
    LEFT JOIN ready_to_wear r ON r.product_id = p.id
    WHERE ${Prisma.join(conditions, ' AND ')}`;

  return {
    page: (skip: number, take: number) => Prisma.sql`
      SELECT id, min_price AS "minPrice", max_price AS "maxPrice", min_regular_price AS "minRegularPrice",
        max_discount_percent AS "maxDiscountPercent", rtw_min_price AS "readyToWearMinPrice",
        rtw_max_price AS "readyToWearMaxPrice", stock_groups AS "stockGroups"
      FROM (${priced}) priced
      ORDER BY ${ORDER_BY[sort]}
      LIMIT ${take} OFFSET ${skip}`,
    count: Prisma.sql`SELECT COUNT(*)::int AS total FROM (${priced}) priced`,
  };
}

// `id` là tie-breaker để thứ tự giữa các trang ổn định.
const ORDER_BY = {
  newest: Prisma.sql`created_at DESC, id DESC`,
  price_asc: Prisma.sql`min_price ASC, created_at DESC, id DESC`,
  price_desc: Prisma.sql`min_price DESC, created_at DESC, id DESC`,
  discount_desc: Prisma.sql`max_discount_percent DESC, created_at DESC, id DESC`,
} as const;

function withUnisex(genders: Gender[]): Gender[] {
  const matched = new Set(genders);
  if (matched.has('MEN') || matched.has('WOMEN')) matched.add('UNISEX');
  return [...matched];
}

// `%` và `_` trong từ khoá là ký tự thường, không phải wildcard.
function escapeLike(value: string): string {
  return value.replace(/[\\%_]/g, (c) => `\\${c}`);
}
