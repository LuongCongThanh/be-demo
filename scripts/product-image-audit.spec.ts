import { spawnSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { findUnderIllustrated, formatAuditReport, requireDatabaseUrl, type AuditProduct } from './product-image-audit.js';

const product = (id: string, imageCount: number, status: AuditProduct['status'] = 'ACTIVE'): AuditProduct => ({
  id,
  slug: `product-${id}`,
  status,
  imageCount,
});

describe('findUnderIllustrated (BR-CAT-29.4 audit)', () => {
  it.each([
    [2, true],
    [3, false],
  ])('BR-CAT-29: an ACTIVE product with %s images is listed=%s [TC-OFFER-009]', (imageCount, listed) => {
    expect(findUnderIllustrated([product('p1', imageCount)]).map((p) => p.id)).toEqual(listed ? ['p1'] : []);
  });

  it('BR-CAT-29: lists ACTIVE and ARCHIVED products with fewer than 3 images, never a DRAFT [TC-OFFER-009]', () => {
    const products = [product('a', 0, 'ACTIVE'), product('b', 1, 'ARCHIVED'), product('c', 0, 'DRAFT'), product('d', 5, 'ACTIVE')];

    expect(findUnderIllustrated(products)).toEqual([
      { id: 'a', slug: 'product-a', status: 'ACTIVE', imageCount: 0 },
      { id: 'b', slug: 'product-b', status: 'ARCHIVED', imageCount: 1 },
    ]);
  });
});

describe('formatAuditReport', () => {
  it('BR-CAT-29: prints a clean line and exit code 0 when no product is short of images [TC-OFFER-009]', () => {
    expect(formatAuditReport([])).toEqual({ exitCode: 0, lines: ['product-image-audit: clean (0 products)'] });
  });

  it('BR-CAT-29: prints one line per product and exit code 1 [TC-OFFER-009]', () => {
    const report = formatAuditReport([{ id: 'p1', slug: 'product-p1', status: 'ACTIVE', imageCount: 2 }]);

    expect(report.exitCode).toBe(1);
    expect(report.lines).toEqual(['product-image-audit: 1 product(s) with fewer than 3 images', '  product p1 (product-p1) ACTIVE: 2 image(s)']);
  });
});

describe('requireDatabaseUrl', () => {
  it('BR-CAT-29: names the missing DATABASE_URL instead of failing inside the driver [TC-OFFER-009]', () => {
    expect(() => requireDatabaseUrl({})).toThrow('DATABASE_URL is not set');
  });
});

describe('CLI', () => {
  it('BR-CAT-29: exits 2, not 1, when the audit could not run [TC-OFFER-009]', () => {
    const result = spawnSync(process.execPath, [join(import.meta.dirname, 'product-image-audit.ts')], {
      cwd: tmpdir(),
      encoding: 'utf8',
      env: { ...process.env, DATABASE_URL: '' },
    });
    expect(result).toMatchObject({ status: 2, stderr: expect.stringContaining('DATABASE_URL is not set') });
  });
});
