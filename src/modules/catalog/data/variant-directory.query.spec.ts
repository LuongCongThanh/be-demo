import { describe, expect, it } from 'vitest';
import { variantDirectorySql } from '#src/modules/catalog/data/variant-directory.query.js';

function compact(sql: { sql: string; values: unknown[] }) {
  return { text: sql.sql.replace(/\s+/g, ' '), values: sql.values };
}

describe('variantDirectorySql (Back-office stock list)', () => {
  it('US-702 AC1: without filters every Variant is listed, sorted by SKU then id, paged in SQL', () => {
    const { text, values } = compact(variantDirectorySql({}).page(20, 10));
    expect(text).toContain('FROM product_variants v JOIN products p ON p.id = v.product_id');
    expect(text).not.toContain('WHERE');
    expect(text).toContain('ORDER BY v.sku ASC, v.id ASC LIMIT');
    expect(values).toEqual([10, 20]);
  });

  it('US-702: q matches part of the SKU or the product name, ignoring case and accents; % and _ are literal', () => {
    const { text, values } = compact(variantDirectorySql({ q: 'Áo_1%' }).count);
    expect(text).toContain("unaccent(lower(v.sku)) LIKE '%' || unaccent(lower(");
    expect(text).toContain("OR unaccent(lower(p.name)) LIKE '%' || unaccent(lower(");
    expect(values).toEqual(['Áo\\_1\\%', 'Áo\\_1\\%']);
  });

  it('US-702 AC2: variantIds limits both the page and the count to that set', () => {
    const ids = ['11111111-1111-4111-8111-111111111111'];
    const page = compact(variantDirectorySql({ variantIds: ids }).page(0, 20));
    const count = compact(variantDirectorySql({ variantIds: ids }).count);
    expect(page.text).toContain('v.id = ANY(');
    expect(count.text).toContain('SELECT COUNT(*)::int AS total');
    expect(count.text).toContain('v.id = ANY(');
    expect(count.values).toEqual([ids]);
  });
});
