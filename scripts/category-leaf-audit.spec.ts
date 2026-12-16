import { spawnSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { findLeafViolations, formatAuditReport, requireDatabaseUrl, type AuditCategory, type AuditProduct } from './category-leaf-audit.js';

const category = (id: string, parentId: string | null = null): AuditCategory => ({
  id,
  slug: `slug-${id}`,
  name: `Name ${id}`,
  parentId,
});
const product = (id: string, categoryId: string, status: AuditProduct['status'] = 'ACTIVE'): AuditProduct => ({
  id,
  slug: `product-${id}`,
  status,
  categoryId,
});

describe('findLeafViolations (AC03 audit)', () => {
  it('BR-CAT-32.2: returns no violation for a tree whose products all sit on leaves', () => {
    const categories = [category('root'), category('leaf-a', 'root'), category('leaf-b', 'root')];
    const products = [product('p1', 'leaf-a'), product('p2', 'leaf-b')];

    expect(findLeafViolations(categories, products)).toEqual([]);
  });

  it('BR-CAT-32.2: reports a parent category that holds products, with its child count and products', () => {
    const categories = [category('root'), category('leaf-a', 'root'), category('leaf-b', 'root')];
    const products = [product('p1', 'root'), product('p2', 'leaf-a')];

    expect(findLeafViolations(categories, products)).toEqual([
      {
        categoryId: 'root',
        categorySlug: 'slug-root',
        categoryName: 'Name root',
        childCount: 2,
        products: [{ id: 'p1', slug: 'product-p1', status: 'ACTIVE' }],
      },
    ]);
  });

  it('BR-CAT-32.2: accepts products on a hidden leaf category (the audit reads no visibility)', () => {
    const categories = [category('root'), category('hidden-leaf', 'root')];

    expect(findLeafViolations(categories, [product('p1', 'hidden-leaf')])).toEqual([]);
  });

  it('BR-CAT-32.2: counts products of every status on a parent category', () => {
    const categories = [category('root'), category('leaf', 'root')];
    const products = [product('p1', 'root', 'DRAFT'), product('p2', 'root', 'ACTIVE'), product('p3', 'root', 'ARCHIVED')];

    const [violation] = findLeafViolations(categories, products);

    expect(violation?.products.map((p) => p.status)).toEqual(['DRAFT', 'ACTIVE', 'ARCHIVED']);
  });
});

describe('formatAuditReport', () => {
  it('BR-CAT-32.2: prints a clean line and exit code 0 when there is no violation', () => {
    expect(formatAuditReport([])).toEqual({ exitCode: 0, lines: ['category-leaf-audit: clean (0 violations)'] });
  });

  it('BR-CAT-32.2: prints one line per violating category and product with exit code 1', () => {
    const report = formatAuditReport([
      {
        categoryId: 'root',
        categorySlug: 'slug-root',
        categoryName: 'Name root',
        childCount: 2,
        products: [{ id: 'p1', slug: 'product-p1', status: 'DRAFT' }],
      },
    ]);

    expect(report.exitCode).toBe(1);
    expect(report.lines).toEqual([
      'category-leaf-audit: 1 violation(s) — parent categories holding products',
      'category root (slug-root, "Name root"): 2 child(ren), 1 product(s)',
      '  product p1 (product-p1) DRAFT',
    ]);
  });
});

describe('requireDatabaseUrl', () => {
  it('BR-CAT-32.2: names the missing DATABASE_URL instead of failing inside the driver', () => {
    expect(() => requireDatabaseUrl({})).toThrow('DATABASE_URL is not set');
    expect(() => requireDatabaseUrl({ DATABASE_URL: '   ' })).toThrow('DATABASE_URL is not set');
  });

  it('BR-CAT-32.2: returns the connection string when it is set', () => {
    expect(requireDatabaseUrl({ DATABASE_URL: 'postgresql://u:p@localhost:5432/db' })).toBe('postgresql://u:p@localhost:5432/db');
  });
});

describe('CLI', () => {
  it('BR-CAT-32.2: exits 2, not 1, when the audit could not run', () => {
    const result = spawnSync(process.execPath, [join(import.meta.dirname, 'category-leaf-audit.ts')], {
      cwd: tmpdir(),
      encoding: 'utf8',
      env: { ...process.env, DATABASE_URL: '' },
    });
    expect(result).toMatchObject({ status: 2, stderr: expect.stringContaining('DATABASE_URL is not set') });
  });
});
