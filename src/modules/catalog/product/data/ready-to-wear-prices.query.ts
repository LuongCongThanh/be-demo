import { Prisma } from '#src/generated/prisma/client.js';

/**
 * Các CTE giá Hàng có sẵn cho danh sách storefront; CTE cuối `ready_to_wear` có một dòng cho mỗi Sản phẩm đang bán Hàng
 * có sẵn: `min_price`, `max_price` (Giá áp dụng), `min_regular_price`, `max_discount_percent`, `sale_count`,
 * `stock_groups` (mảng các nhóm id Biến thể; còn hàng khi mỗi nhóm có một Biến thể còn tồn).
 *
 * - Giá áp dụng = Giá khuyến mãi đang hiệu lực lúc `at`, ngược lại là Giá bán (BR-PRC-03). Mức giảm theo % làm tròn
 *   xuống, số nguyên (BR-PRC-04 dùng tỷ lệ chính xác; đây chỉ để hiển thị và sắp xếp).
 * - Sản phẩm thường: bật Hàng có sẵn và có Biến thể ACTIVE; tắt Hàng có sẵn thì bỏ qua Biến thể (ticket 122 Q5).
 * - Bộ vest: các món bán được như `isReadyToWearSellable` (ACTIVE, bật Hàng có sẵn, cân nặng, Phom, Biến thể ACTIVE); cần
 *   Áo vest và Quần âu; giá là tổng từng món (BR-CAT-26.4, ticket 83 Q3), giảm giá theo các món (ticket 122 Q8).
 */
export function readyToWearPricesSql(at: Date): Prisma.Sql {
  return Prisma.sql`
    variant_prices AS (
      SELECT v.id AS variant_id, v.product_id, v.price AS regular_price, COALESCE(sp.price, v.price) AS effective_price,
        sp.id IS NOT NULL AS on_sale, COALESCE(((v.price - sp.price) * 100) / v.price, 0) AS discount_percent
      FROM product_variants v
      LEFT JOIN sale_prices sp ON sp.variant_id = v.id AND sp.starts_at <= ${at} AND sp.ends_at > ${at}
      WHERE v.status = 'ACTIVE'
    ),
    variant_stats AS (
      SELECT vp.product_id, MIN(vp.effective_price) AS min_price, MAX(vp.effective_price) AS max_price,
        MIN(vp.regular_price) AS min_regular_price, MAX(vp.discount_percent) AS max_discount_percent,
        COUNT(*) FILTER (WHERE vp.on_sale) AS sale_count, jsonb_agg(vp.variant_id) AS variant_ids
      FROM variant_prices vp
      GROUP BY vp.product_id
    ),
    suit_stats AS (
      SELECT sc.suit_id AS product_id, SUM(vs.min_price)::bigint AS min_price, SUM(vs.max_price)::bigint AS max_price,
        SUM(vs.min_regular_price)::bigint AS min_regular_price, MAX(vs.max_discount_percent) AS max_discount_percent,
        SUM(vs.sale_count)::bigint AS sale_count, jsonb_agg(vs.variant_ids) AS stock_groups
      FROM suit_components sc
      JOIN products s ON s.id = sc.suit_id AND s.garment_type = 'SUIT' AND s.ready_to_wear_enabled
      JOIN products c ON c.id = sc.component_id AND c.status = 'ACTIVE' AND c.ready_to_wear_enabled
        AND c.weight_grams IS NOT NULL AND (c.garment_type IS NULL OR c.fit IS NOT NULL)
      JOIN variant_stats vs ON vs.product_id = c.id
      GROUP BY sc.suit_id
      HAVING bool_or(sc.garment_type = 'JACKET') AND bool_or(sc.garment_type = 'TROUSERS')
    ),
    ready_to_wear AS (
      SELECT vs.product_id, vs.min_price, vs.max_price, vs.min_regular_price, vs.max_discount_percent, vs.sale_count,
        jsonb_build_array(vs.variant_ids) AS stock_groups
      FROM variant_stats vs
      JOIN products op ON op.id = vs.product_id AND op.ready_to_wear_enabled AND op.garment_type IS DISTINCT FROM 'SUIT'
      UNION ALL
      SELECT product_id, min_price, max_price, min_regular_price, max_discount_percent, sale_count, stock_groups FROM suit_stats
    )`;
}
