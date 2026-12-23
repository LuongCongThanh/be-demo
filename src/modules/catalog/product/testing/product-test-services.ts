import { FakeClock } from '#src/infrastructure/clock/testing/fake-clock.js';
import { InMemoryAuditLog } from '#src/infrastructure/audit/testing/in-memory-audit-log.js';
import { ImageStorage } from '#src/infrastructure/storage/storage.port.js';
import { fakeTransactionContext, type TransactionalPrismaMock } from '#src/infrastructure/database/testing/fake-transaction-context.js';
import { CategoryService } from '#src/modules/catalog/category/services/category.service.js';
import type { PricingService } from '#src/modules/catalog/pricing/services/pricing.service.js';
import type { StyleOptionService } from '#src/modules/catalog/style-option/services/style-option.service.js';
import type { ProductOptionService } from '#src/modules/catalog/product-option/services/product-option.service.js';
import { StorefrontSuitService } from '#src/modules/catalog/product/services/storefront-suit.service.js';
import { AdminSuitService } from '#src/modules/catalog/product/services/admin-suit.service.js';
import { ProductPublishStateService } from '#src/modules/catalog/product/services/product-publish-state.service.js';
import { PrismaSuitComponentRepository } from '#src/modules/catalog/product/data/prisma-suit-component.repository.js';
import { AdminProductFabricService } from '#src/modules/catalog/product/services/admin-product-fabric.service.js';
import { AdminProductImageService } from '#src/modules/catalog/product/services/admin-product-image.service.js';
import { AdminProductVariantService } from '#src/modules/catalog/product/services/admin-product-variant.service.js';
import { AdminProductService } from '#src/modules/catalog/product/services/admin-product.service.js';
import { ProductService } from '#src/modules/catalog/product/services/product.service.js';
import { StorefrontProductListService } from '#src/modules/catalog/product/services/storefront-product-list.service.js';
import { ReadyToWearStatsService } from '#src/modules/catalog/product/services/ready-to-wear-stats.service.js';
import { PrismaProductFabricRepository } from '#src/modules/catalog/product/data/prisma-product-fabric.repository.js';
import { PrismaProductImageRepository } from '#src/modules/catalog/product/data/prisma-product-image.repository.js';
import { PrismaProductStorefrontRepository } from '#src/modules/catalog/product/data/prisma-product-storefront.repository.js';
import { PrismaProductRepository } from '#src/modules/catalog/product/data/prisma-product.repository.js';
import type { InventoryService } from '#src/modules/inventory/services/inventory.service.js';
import { productResponseServices } from '#src/modules/catalog/product/testing/product-response-services.js';

type PrismaMock = Partial<TransactionalPrismaMock> & Record<string, unknown>;
type DbMock = { [table: string]: { [method: string]: (args: unknown) => Promise<unknown> } };

/** `n` khoá ảnh khác nhau, đúng dạng adapter đọc để đếm ảnh (BR-CAT-29.1). */
export function imageKeys(n: number): { storageKey: string }[] {
  return Array.from({ length: n }, (_, i) => ({ storageKey: `products/p1/image-${i}.jpg` }));
}

/**
 * Service của product chạy trên adapter Prisma thật với Prisma giả. Feature/module khác thay bằng bản giả
 * đọc/ghi cùng Prisma giả (size/màu, dòng tồn kho), nên assert trên Prisma giả vẫn như trước.
 */
export function productTestServices(prisma: PrismaMock, storage: Partial<ImageStorage> = { publicUrl: () => null }) {
  const withTx = { $transaction: () => Promise.reject(new Error('no $transaction mock')), ...prisma };
  const { txHost, transactionRunner } = fakeTransactionContext(withTx as TransactionalPrismaMock);
  const db = () => txHost.tx as unknown as DbMock;
  // Fake audit ghi trong giao dịch của Prisma giả; ném lỗi nếu service ghi audit ngoài giao dịch (ticket 89).
  const audit = new InMemoryAuditLog();
  audit.inTransaction = () => txHost.isTransactionActive();
  const options = {
    findSize: (id: string) => db().size.findUnique({ where: { id } }),
    findColor: (id: string) => db().color.findUnique({ where: { id } }),
  } as unknown as ProductOptionService;
  const inventory = {
    createEmptyLevel: (variantId: string) => db().inventory.create({ data: { variantId, quantity: 0 } }),
    // Không có Giữ hàng trên Prisma giả: Số lượng bán được bằng Tồn kho.
    getAvailability: async (variantIds: string[]) =>
      ((await db().inventory.findMany({ where: { variantId: { in: variantIds } } })) as { variantId: string; quantity: number }[]).map((level) => ({
        variantId: level.variantId,
        quantity: level.quantity,
        availableQuantity: Math.max(0, level.quantity),
      })),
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
  // Feature style-option giả trên cùng Prisma giả: chỉ `listVisible` được product gọi.
  const styles = {
    listVisible: (kind: string) => db().styleOption.findMany({ where: { kind, isHidden: false } }),
  } as unknown as StyleOptionService;
  const products = new PrismaProductRepository(txHost);
  const publishState = new ProductPublishStateService(products);
  const productFabrics = new AdminProductFabricService(products, new PrismaProductFabricRepository(txHost), transactionRunner, publishState, audit);
  const storefront = new PrismaProductStorefrontRepository(txHost);
  const stats = new ReadyToWearStatsService(inventory);
  const suits = new AdminSuitService(products, new PrismaSuitComponentRepository(txHost), transactionRunner, publishState, audit);
  const services = {
    product: new ProductService(
      storefront,
      pricing,
      stats,
      productFabrics,
      styles,
      new StorefrontSuitService(storefront, inventory),
      new FakeClock(),
    ),
    admin: new AdminProductService(products, categories, transactionRunner, stats, suits, publishState, audit, new FakeClock()),
    variants: new AdminProductVariantService(products, options, pricing, inventory, transactionRunner, suits, publishState, audit, new FakeClock()),
    images: new AdminProductImageService(new PrismaProductImageRepository(txHost), products, options, imageStorage, transactionRunner, audit),
  };
  return {
    ...productResponseServices(services, imageStorage),
    list: new StorefrontProductListService(storefront, imageStorage, inventory, new FakeClock()),
    audit,
  };
}
