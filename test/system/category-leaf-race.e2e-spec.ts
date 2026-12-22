import { INestApplication } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { ConflictError, InvalidInputError } from '#src/common/errors/business-errors.js';
import { PrismaService } from '#src/infrastructure/database/prisma.service.js';
import { AdminCategoryService } from '#src/modules/catalog/category/services/admin-category.service.js';
import { AdminProductService } from '#src/modules/catalog/product/services/admin-product.service.js';
import { createCategoryFixture, deleteCategoriesByNamePrefix } from '../support/catalog-fixtures.js';
import { createTestApp } from '../support/create-test-app.js';
import { createTestUser } from '../support/create-test-user.js';

const PREFIX = 'CategoryLeafRaceE2E';
const ROUNDS = 20;

/** Chạy hai thao tác cùng lúc: cả hai chờ một barrier rồi mới bắt đầu, nên không bên nào có lợi thế khởi động. */
async function raceAfterBarrier<A, B>(first: () => Promise<A>, second: () => Promise<B>) {
  let release!: () => void;
  const barrier = new Promise<void>((resolve) => (release = resolve));
  const settled = Promise.allSettled([barrier.then(first), barrier.then(second)]);
  release();
  return settled;
}

/** Đúng một bên thắng; bên thua bị từ chối đúng vì quy tắc lá: phía Sản phẩm 400, phía Danh mục 409. */
function expectOneWinnerByLeafRule(product: PromiseSettledResult<unknown>, category: PromiseSettledResult<unknown>) {
  expect([product.status, category.status].sort()).toEqual(['fulfilled', 'rejected']);
  if (product.status === 'rejected') expect(product.reason).toBeInstanceOf(InvalidInputError);
  if (category.status === 'rejected') expect(category.reason).toBeInstanceOf(ConflictError);
}

describe('Leaf-only assignment under concurrency on PostgreSQL (e2e, ADR 0033)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let products: AdminProductService;
  let categories: AdminCategoryService;
  /** Người thực hiện thật: `audit_logs.actor_user_id` có FK tới `users` (ticket 89). */
  let actorId: string;
  const suffix = randomUUID().slice(0, 8);

  beforeAll(async () => {
    app = (await createTestApp()).app;
    prisma = app.get(PrismaService);
    products = app.get(AdminProductService, { strict: false });
    categories = app.get(AdminCategoryService, { strict: false });
    actorId = (await createTestUser(prisma, { emailDomain: '@category-leaf-race.test', emailSuffix: 'admin', role: 'ADMIN' })).id;
  });

  afterAll(async () => {
    try {
      await prisma.product.deleteMany({ where: { name: { startsWith: PREFIX } } });
      await deleteCategoriesByNamePrefix(prisma, PREFIX);
      await prisma.auditLog.deleteMany({ where: { actorUserId: actorId } });
      await prisma.user.deleteMany({ where: { id: actorId } });
    } finally {
      await app.close();
    }
  });

  async function expectLeafRuleHolds(leafId: string) {
    const [productCount, childCount] = await Promise.all([
      prisma.product.count({ where: { categoryId: leafId } }),
      prisma.category.count({ where: { parentId: leafId } }),
    ]);
    expect(productCount === 0 || childCount === 0).toBe(true);
  }

  it('BR-CAT-32: concurrent product assignment and child creation on one leaf never leave a product on a parent [TC-CATLEAF-007]', async () => {
    for (let round = 0; round < ROUNDS; round++) {
      const leaf = await createCategoryFixture(prisma, PREFIX, { label: `leaf ${suffix} ${round}` });

      const [assign, addChild] = await raceAfterBarrier(
        () => products.create({ name: `${PREFIX} product ${suffix} ${round}`, categoryId: leaf.id, weightGrams: 100, gender: 'UNISEX' }, actorId),
        () => categories.create({ name: `${PREFIX} child ${suffix} ${round}`, parentId: leaf.id }, actorId),
      );

      expectOneWinnerByLeafRule(assign, addChild);
      await expectLeafRuleHolds(leaf.id);
    }
  });

  it('BR-CAT-32: concurrent product move and category move onto one leaf never leave a product on a parent [TC-CATLEAF-009]', async () => {
    for (let round = 0; round < ROUNDS; round++) {
      const [start, leaf] = await Promise.all([
        createCategoryFixture(prisma, PREFIX, { label: `start ${suffix} ${round}` }),
        createCategoryFixture(prisma, PREFIX, { label: `target ${suffix} ${round}` }),
      ]);
      // Qua service để có bản dịch `en`: PATCH Danh mục đọc revision bản Anh, Danh mục chèn thô không có.
      const moved = await categories.create({ name: `${PREFIX} moved ${suffix} ${round}` }, actorId);
      const product = await products.create(
        {
          name: `${PREFIX} moving product ${suffix} ${round}`,
          categoryId: start.id,
          weightGrams: 100,
          gender: 'UNISEX',
        },
        actorId,
      );

      const [moveProduct, moveCategory] = await raceAfterBarrier(
        () => products.update(product.id, { categoryId: leaf.id }, actorId),
        () => categories.update(moved.id, { parentId: leaf.id }, actorId),
      );

      expectOneWinnerByLeafRule(moveProduct, moveCategory);
      await expectLeafRuleHolds(leaf.id);
    }
  });
});
