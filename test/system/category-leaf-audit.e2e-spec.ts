import { INestApplication } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { PrismaService } from '#src/infrastructure/database/prisma.service.js';
import { runCategoryLeafAudit } from '../../scripts/category-leaf-audit.js';
import { createCategoryFixture, deleteCategoriesByNamePrefix } from '../support/catalog-fixtures.js';
import { createTestApp } from '../support/create-test-app.js';

const PREFIX = 'CategoryLeafAuditE2E';

describe('Category leaf audit script on PostgreSQL (e2e, AC03, ADR 0033)', () => {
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

  it('BR-CAT-32.2: reports a parent category holding a product inserted directly, and nothing for a clean tree [TC-CATLEAF-008]', async () => {
    const root = await createCategoryFixture(prisma, PREFIX, { label: `root ${suffix}` });
    const leaf = await createCategoryFixture(prisma, PREFIX, { label: `leaf ${suffix}`, parentId: root.id });
    const hiddenLeaf = await createCategoryFixture(prisma, PREFIX, { label: `hidden ${suffix}`, parentId: root.id, isVisible: false });
    await prisma.product.createMany({
      data: [
        { name: `${PREFIX} on leaf ${suffix}`, slug: `category-leaf-audit-p1-${suffix}`, categoryId: leaf.id, weightGrams: 100 },
        { name: `${PREFIX} on hidden ${suffix}`, slug: `category-leaf-audit-p2-${suffix}`, categoryId: hiddenLeaf.id, weightGrams: 100 },
      ],
    });
    const ours = (ids: string[]) => ids.filter((id) => [root.id, leaf.id, hiddenLeaf.id].includes(id));

    const clean = await runCategoryLeafAudit(prisma);
    expect(ours(clean.map((v) => v.categoryId))).toEqual([]);

    // Chèn thô qua Prisma, bỏ qua quy tắc lá của service: Sản phẩm ARCHIVED ở Danh mục cha.
    const violating = await prisma.product.create({
      data: {
        name: `${PREFIX} on root ${suffix}`,
        slug: `category-leaf-audit-p3-${suffix}`,
        categoryId: root.id,
        weightGrams: 100,
        status: 'ARCHIVED',
      },
    });

    const dirty = await runCategoryLeafAudit(prisma);
    const reported = dirty.filter((v) => ours([v.categoryId]).length > 0);
    expect(reported).toEqual([
      {
        categoryId: root.id,
        categorySlug: root.slug,
        categoryName: root.name,
        childCount: 2,
        products: [{ id: violating.id, slug: violating.slug, status: 'ARCHIVED' }],
      },
    ]);
  });
});
