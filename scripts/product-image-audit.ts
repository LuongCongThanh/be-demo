/**
 * AC07 (ticket 80, BR-CAT-29.4): rà soát chỉ đọc — liệt kê Sản phẩm ACTIVE và ARCHIVED có dưới 3 ảnh. Luật "≥ 3 ảnh" chỉ
 * kiểm khi sang `active`, nên Sản phẩm cũ giữ nguyên trạng thái; chạy script này để vận hành bổ sung ảnh trước khi
 * Sản phẩm đó được mở bán lại hoặc đổi Phương thức bán.
 *
 * Usage (đọc DATABASE_URL từ môi trường hoặc .env; không ghi gì vào DB):
 *   npx tsx scripts/product-image-audit.ts
 *
 * Exit 0 = sạch; exit 1 = có Sản phẩm thiếu ảnh (in id, slug, trạng thái, số ảnh); exit 2 = không chạy được.
 */
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { PrismaClient } from '../src/generated/prisma/client.js';

/** Cùng giá trị với `MIN_PUBLISH_IMAGES` ở `product-offering.rules.ts`; script không import code ứng dụng. */
const MIN_IMAGES = 3;

export interface AuditProduct {
  id: string;
  slug: string;
  status: 'DRAFT' | 'ACTIVE' | 'ARCHIVED';
  imageCount: number;
}

/** Sản phẩm ACTIVE hoặc ARCHIVED có dưới 3 dòng `product_images` (ảnh chung hay theo màu đều tính). */
export function findUnderIllustrated(products: AuditProduct[]): AuditProduct[] {
  return products
    .filter((p) => p.status !== 'DRAFT' && p.imageCount < MIN_IMAGES)
    .map(({ id, slug, status, imageCount }) => ({ id, slug, status, imageCount }));
}

export function formatAuditReport(products: AuditProduct[]): { exitCode: 0 | 1; lines: string[] } {
  if (products.length === 0) return { exitCode: 0, lines: ['product-image-audit: clean (0 products)'] };
  return {
    exitCode: 1,
    lines: [
      `product-image-audit: ${products.length} product(s) with fewer than ${MIN_IMAGES} images`,
      ...products.map((p) => `  product ${p.id} (${p.slug}) ${p.status}: ${p.imageCount} image(s)`),
    ],
  };
}

/** Chỉ đọc: một truy vấn SELECT, không transaction ghi. */
export async function runProductImageAudit(prisma: Pick<PrismaClient, 'product'>): Promise<AuditProduct[]> {
  const rows = await prisma.product.findMany({
    where: { status: { in: ['ACTIVE', 'ARCHIVED'] } },
    select: { id: true, slug: true, status: true, _count: { select: { images: true } } },
    orderBy: { slug: 'asc' },
  });
  return findUnderIllustrated(rows.map(({ _count, ...product }) => ({ ...product, imageCount: _count.images })));
}

/** Without this, a missing URL surfaces from `pg` as "client password must be a string". */
export function requireDatabaseUrl(env: Record<string, string | undefined>): string {
  const url = env.DATABASE_URL?.trim();
  if (!url) throw new Error('DATABASE_URL is not set: export it or add it to .env, then run again');
  return url;
}

async function main(): Promise<number> {
  await import('dotenv/config');
  const connectionString = requireDatabaseUrl(process.env);
  const [{ PrismaClient }, { PrismaPg }] = await Promise.all([import('../src/generated/prisma/client.js'), import('@prisma/adapter-pg')]);
  const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString }) });
  try {
    const report = formatAuditReport(await runProductImageAudit(prisma));
    for (const line of report.lines) console.log(line);
    return report.exitCode;
  } finally {
    await prisma.$disconnect();
  }
}

if (process.argv[1] && resolve(process.argv[1]) === resolve(fileURLToPath(import.meta.url))) {
  main().then(
    (code) => process.exit(code),
    (error: unknown) => {
      console.error(`product-image-audit failed: ${error instanceof Error ? error.message : String(error)}`);
      process.exit(2);
    },
  );
}
