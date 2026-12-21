import { INestApplication } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { PrismaService } from '#src/infrastructure/database/prisma.service.js';
import { runProductImageAudit } from '../../../scripts/product-image-audit.js';
import { createCategoryFixture, deleteCategoriesByNamePrefix } from '../../support/catalog-fixtures.js';
import { createTestApp } from '../../support/create-test-app.js';

const PREFIX = 'ProductImageAuditE2E';

describe('Product image audit script on PostgreSQL (e2e, AC07, BR-CAT-29.4)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  const suffix = randomUUID().slice(0, 8);

  beforeAll(async () => {
    app = (await createTestApp()).app;
    prisma = app.get(PrismaService);
  });

  afterAll(async () => {
    try {
      await prisma.product.deleteMany({ where: { name: { startsWith: PREFIX } } });
      await deleteCategoriesByNamePrefix(prisma, PREFIX);
    } finally {
      await app.close();
    }
  });

  it('BR-CAT-29.4: lists ACTIVE and ARCHIVED products with fewer than 3 images, keeps their status and writes nothing [TC-OFFER-009]', async () => {
    const category = await createCategoryFixture(prisma, PREFIX, { label: suffix });
    const make = async (label: string, status: 'DRAFT' | 'ACTIVE' | 'ARCHIVED', images: number) => {
      const name = `${PREFIX} ${label} ${suffix}`;
      const product = await prisma.product.create({
        data: { name, slug: `product-image-audit-${label}-${suffix}`, categoryId: category.id, weightGrams: 100, status },
      });
      await prisma.productImage.createMany({
        data: Array.from({ length: images }, (_, i) => ({
          productId: product.id,
          storageKey: `products/${product.id}/${randomUUID()}`,
          sortOrder: i,
        })),
      });
      return product;
    };
    const ours = (products: { id: string }[], ids: string[]) => products.map((p) => p.id).filter((id) => ids.includes(id));

    const full = await make('full', 'ACTIVE', 3);
    const draft = await make('draft', 'DRAFT', 0);
    const clean = await runProductImageAudit(prisma);
    expect(ours(clean, [full.id, draft.id])).toEqual([]);

    const shortActive = await make('short-active', 'ACTIVE', 2);
    const noneArchived = await make('none-archived', 'ARCHIVED', 0);
    const before = await prisma.product.findMany({
      where: { id: { in: [full.id, draft.id, shortActive.id, noneArchived.id] } },
      orderBy: { id: 'asc' },
    });
    const imagesBefore = await prisma.productImage.count({ where: { productId: { in: before.map((p) => p.id) } } });

    const dirty = await runProductImageAudit(prisma);

    expect(dirty.filter((p) => [shortActive.id, noneArchived.id].includes(p.id))).toEqual([
      // Sắp theo slug.
      { id: noneArchived.id, slug: noneArchived.slug, status: 'ARCHIVED', imageCount: 0 },
      { id: shortActive.id, slug: shortActive.slug, status: 'ACTIVE', imageCount: 2 },
    ]);
    expect(ours(dirty, [full.id, draft.id])).toEqual([]);
    expect(await prisma.product.findMany({ where: { id: { in: before.map((p) => p.id) } }, orderBy: { id: 'asc' } })).toEqual(before);
    expect(await prisma.productImage.count({ where: { productId: { in: before.map((p) => p.id) } } })).toBe(imagesBefore);
  });
});
