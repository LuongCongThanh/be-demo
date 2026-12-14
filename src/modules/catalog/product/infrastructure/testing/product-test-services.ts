import { ImageStorage } from '#src/infrastructure/storage/storage.port.js';
import { fakeTransactionContext, type TransactionalPrismaMock } from '#src/infrastructure/database/testing/fake-transaction-context.js';
import { CategoryService } from '#src/modules/catalog/category/application/category.service.js';
import type { PricingService } from '#src/modules/catalog/pricing/application/pricing.service.js';
import type { ProductOptionService } from '#src/modules/catalog/product-option/application/product-option.service.js';
import { AdminProductImageService } from '#src/modules/catalog/product/application/admin-product-image.service.js';
import { AdminProductVariantService } from '#src/modules/catalog/product/application/admin-product-variant.service.js';
import { AdminProductService } from '#src/modules/catalog/product/application/admin-product.service.js';
import { ProductService } from '#src/modules/catalog/product/application/product.service.js';
import { PrismaProductImageRepository } from '#src/modules/catalog/product/infrastructure/prisma-product-image.repository.js';
import { PrismaProductStorefrontRepository } from '#src/modules/catalog/product/infrastructure/prisma-product-storefront.repository.js';
import { PrismaProductRepository } from '#src/modules/catalog/product/infrastructure/prisma-product.repository.js';
import type { InventoryService } from '#src/modules/inventory/application/inventory.service.js';

type PrismaMock = Partial<TransactionalPrismaMock> & Record<string, unknown>;
type DbMock = { [table: string]: { [method: string]: (args: unknown) => Promise<unknown> } };

/**
 * Service của product chạy trên adapter Prisma thật với Prisma giả. Feature/module khác thay bằng bản giả
 * đọc/ghi cùng Prisma giả (size/màu, dòng tồn kho), nên assert trên Prisma giả vẫn như trước.
 */
export function productTestServices(prisma: PrismaMock, storage: Partial<ImageStorage> = { publicUrl: () => null }) {
  const withTx = { $transaction: () => Promise.reject(new Error('no $transaction mock')), ...prisma };
  const { txHost, transactionRunner } = fakeTransactionContext(withTx as TransactionalPrismaMock);
  const db = () => txHost.tx as unknown as DbMock;
  const options = {
    findSize: (id: string) => db().size.findUnique({ where: { id } }),
    findColor: (id: string) => db().color.findUnique({ where: { id } }),
  } as unknown as ProductOptionService;
  const inventory = {
    createEmptyLevel: (variantId: string) => db().inventory.create({ data: { variantId, quantity: 0, reservedQuantity: 0 } }),
  } as unknown as InventoryService;
  const pricing = {
    findActiveSalePrices: async () => new Map(),
    assertPriceAboveSalePrices: async () => undefined,
  } as unknown as PricingService;
  const imageStorage = storage as ImageStorage;
  // Feature category giả trên cùng Prisma giả: khoá cây là `$queryRaw` và bắt buộc trong giao dịch như adapter thật.
  const categories = new CategoryService({
    acquireCategoryTreeWriteLock: async () => {
      if (!txHost.isTransactionActive()) throw new Error('acquireCategoryTreeWriteLock outside a transaction');
      await (db() as unknown as { $queryRaw: (sql: TemplateStringsArray) => Promise<unknown> })
        .$queryRaw`SELECT pg_advisory_xact_lock(724061319)::text`;
    },
    findCategoryId: async (id: string) =>
      ((await db().category.findUnique({ where: { id }, select: { id: true } })) as { id: string } | null)?.id ?? null,
    countChildCategories: (id: string) => db().category.count({ where: { parentId: id } }),
  } as unknown as ConstructorParameters<typeof CategoryService>[0]);
  const products = new PrismaProductRepository(txHost);
  return {
    product: new ProductService(new PrismaProductStorefrontRepository(txHost), pricing, imageStorage),
    admin: new AdminProductService(products, imageStorage, categories, transactionRunner),
    variants: new AdminProductVariantService(products, options, pricing, inventory, transactionRunner),
    images: new AdminProductImageService(new PrismaProductImageRepository(txHost), options, imageStorage, transactionRunner),
  };
}
