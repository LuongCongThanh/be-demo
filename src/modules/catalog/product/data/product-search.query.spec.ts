import { describe, expect, it } from 'vitest';
import { productSearchSql } from '#src/modules/catalog/product/data/product-search.query.js';
import type { ProductSearch } from '#src/modules/catalog/product/models/product-search.js';

const AT = new Date('2026-12-20T00:00:00Z');

/** SQL của trang đầu, khoảng trắng gộp lại, kèm các giá trị bind. */
function page(search: ProductSearch) {
  const sql = productSearchSql(search, AT).page(0, 20);
  return { text: sql.sql.replace(/\s+/g, ' '), values: sql.values };
}

describe('productSearchSql (storefront list)', () => {
  it('BR-CAT-27: a product is listed when it sells ready-to-wear or has a bespoke price from [TC-LIST-001]', () => {
    const { text } = page({});
    expect(text).toContain("p.status = 'ACTIVE' AND (r.product_id IS NOT NULL OR (p.bespoke_enabled AND p.bespoke_price_from IS NOT NULL))");
    expect(text).toContain('LEFT JOIN ready_to_wear r ON r.product_id = p.id');
    expect(text).toContain('COALESCE(r.min_price, p.bespoke_price_from) AS min_price');
  });

  it('BR-CAT-27: size and color match only ACTIVE variants of a product selling ready-to-wear [TC-LIST-002]', () => {
    const { text, values } = page({ size: ['M'], color: ['WHT'] });
    expect(text).toContain('p.ready_to_wear_enabled AND EXISTS ( SELECT 1 FROM product_variants fv');
    expect(text).toContain("fv.product_id = p.id AND fv.status = 'ACTIVE'");
    expect(values).toEqual(expect.arrayContaining(['M', 'WHT']));
  });

  it('BR-CAT-27: price filters compare the list price, and price sorts order by it [TC-LIST-003]', () => {
    const { text, values } = page({ minPrice: 350_000, maxPrice: 400_000, onSale: true, sort: 'price_asc' });
    expect(text).toContain('COALESCE(r.min_price, p.bespoke_price_from) >=');
    expect(text).toContain('COALESCE(r.min_price, p.bespoke_price_from) <=');
    expect(text).toContain('r.sale_count > 0');
    expect(text).toContain('ORDER BY min_price ASC, created_at DESC, id DESC');
    expect(values).toEqual(expect.arrayContaining([350_000, 400_000]));
  });

  it('BR-CAT-26.4: a suit sells ready-to-wear only with a sellable jacket and trousers, priced as their sum [TC-LIST-005]', () => {
    const { text } = page({});
    expect(text).toContain("HAVING bool_or(sc.garment_type = 'JACKET') AND bool_or(sc.garment_type = 'TROUSERS')");
    expect(text).toContain('SUM(vs.min_price)::bigint AS min_price');
    expect(text).toContain(
      "c.status = 'ACTIVE' AND c.ready_to_wear_enabled AND c.weight_grams IS NOT NULL AND (c.garment_type IS NULL OR c.fit IS NOT NULL)",
    );
    expect(text).toContain("op.ready_to_wear_enabled AND op.garment_type IS DISTINCT FROM 'SUIT'");
  });

  it('BR-CAT-13, BR-CAT-14: category, gender and search still bind as before', () => {
    const categoryId = '550e8400-e29b-41d4-a716-446655440000';
    const { text, values } = page({ categoryId, gender: ['MEN'], q: '50%_off' });
    expect(text).toContain('WITH RECURSIVE tree AS');
    expect(text).toContain('unaccent(lower(p.name)) LIKE');
    expect(values).toEqual(expect.arrayContaining([categoryId, 'MEN', 'UNISEX', '50\\%\\_off']));
    expect(page({ gender: ['KIDS'] }).values).not.toContain('UNISEX');
  });
});
