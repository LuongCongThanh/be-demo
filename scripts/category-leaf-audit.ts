/**
 * AC03 (ticket 118, ADR 0033): rà soát chỉ đọc — liệt kê Danh mục vừa có Danh mục con vừa có Sản phẩm
 * (mọi trạng thái DRAFT/ACTIVE/ARCHIVED). Chạy trước khi deploy ràng buộc "chỉ gán Sản phẩm vào Danh mục lá".
 *
 * Usage (đọc DATABASE_URL từ môi trường hoặc .env; không ghi gì vào DB):
 *   npx tsx scripts/category-leaf-audit.ts
 *
 * Exit 0 = sạch; exit 1 = có vi phạm (in id, slug, tên Danh mục và id, slug, status từng Sản phẩm).
 */
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { PrismaClient } from '../src/generated/prisma/client.js';

export interface AuditCategory {
  id: string;
  slug: string;
  name: string;
  parentId: string | null;
}

export interface AuditProduct {
  id: string;
  slug: string;
  status: 'DRAFT' | 'ACTIVE' | 'ARCHIVED';
  categoryId: string;
}

export interface LeafViolation {
  categoryId: string;
  categorySlug: string;
  categoryName: string;
  childCount: number;
  products: Pick<AuditProduct, 'id' | 'slug' | 'status'>[];
}

/** Danh mục có ít nhất một con và ít nhất một Sản phẩm (bất kể trạng thái Sản phẩm hay ẩn/hiện Danh mục). */
export function findLeafViolations(categories: AuditCategory[], products: AuditProduct[]): LeafViolation[] {
  const childCount = new Map<string, number>();
  for (const category of categories) {
    if (category.parentId) childCount.set(category.parentId, (childCount.get(category.parentId) ?? 0) + 1);
  }

  const violations: LeafViolation[] = [];
  for (const category of categories) {
    const children = childCount.get(category.id) ?? 0;
    if (children === 0) continue;
    const held = products.filter((p) => p.categoryId === category.id);
    if (held.length === 0) continue;
    violations.push({
      categoryId: category.id,
      categorySlug: category.slug,
      categoryName: category.name,
      childCount: children,
      products: held.map(({ id, slug, status }) => ({ id, slug, status })),
    });
  }
  return violations;
}

export function formatAuditReport(violations: LeafViolation[]): { exitCode: 0 | 1; lines: string[] } {
  if (violations.length === 0) return { exitCode: 0, lines: ['category-leaf-audit: clean (0 violations)'] };
  const lines = [`category-leaf-audit: ${violations.length} violation(s) — parent categories holding products`];
  for (const v of violations) {
    lines.push(`category ${v.categoryId} (${v.categorySlug}, "${v.categoryName}"): ${v.childCount} child(ren), ${v.products.length} product(s)`);
    for (const p of v.products) lines.push(`  product ${p.id} (${p.slug}) ${p.status}`);
  }
  return { exitCode: 1, lines };
}

/** Chỉ đọc: hai truy vấn SELECT, không transaction ghi. */
export async function runCategoryLeafAudit(prisma: Pick<PrismaClient, 'category' | 'product'>): Promise<LeafViolation[]> {
  const categories = await prisma.category.findMany({
    select: { id: true, slug: true, name: true, parentId: true },
    orderBy: { slug: 'asc' },
  });
  const products = await prisma.product.findMany({
    where: { category: { children: { some: {} } } },
    select: { id: true, slug: true, status: true, categoryId: true },
    orderBy: { slug: 'asc' },
  });
  return findLeafViolations(categories, products);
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
    const report = formatAuditReport(await runCategoryLeafAudit(prisma));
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
      console.error(`category-leaf-audit failed: ${error instanceof Error ? error.message : String(error)}`);
      process.exit(2);
    },
  );
}
