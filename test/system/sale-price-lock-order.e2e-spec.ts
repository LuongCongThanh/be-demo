import { randomUUID } from 'node:crypto';
import { INestApplication } from '@nestjs/common';
import { TransactionHost } from '@nestjs-cls/transactional';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { PrismaTransactionHost } from '#src/infrastructure/database/cls-transaction-runner.js';
import { PrismaService } from '#src/infrastructure/database/prisma.service.js';
import { TransactionRunner } from '#src/infrastructure/database/transaction-runner.port.js';
import { SalePriceRepository } from '#src/modules/catalog/pricing/services/contracts/sale-price.repository.js';
import { CatalogFixtures } from '../support/catalog-fixtures.js';
import { createTestApp } from '../support/create-test-app.js';
import { TestAccounts, type TestAccount } from '../support/test-accounts.js';

const EMAIL_DOMAIN = '@sale-price-lock-order.e2e-test.local';
const CODE_PREFIX = 'E2LO';
const PHONE_PREFIX = '0999333';
const IDEMPOTENCY_PREFIX = 'sale-price-lock-order-e2e-';
const DAY_MS = 86_400_000;

/**
 * Giá khuyến mãi và đặt đơn cùng khoá `product_variants` theo `id` tăng dần (Ticket 55), nên hai giao dịch khoá
 * cùng các Biến thể không chờ vòng nhau.
 */
describe('Sale price and COD placement — product_variants lock order (e2e)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let txHost: PrismaTransactionHost;
  let runner: TransactionRunner;
  let salePrices: SalePriceRepository;
  let accounts: TestAccounts;
  let catalog: CatalogFixtures;
  let admin: TestAccount;
  const quoteIds: string[] = [];

  beforeAll(async () => {
    const created = await createTestApp();
    app = created.app;
    prisma = created.moduleFixture.get(PrismaService);
    txHost = created.moduleFixture.get(TransactionHost);
    runner = created.moduleFixture.get(TransactionRunner);
    salePrices = created.moduleFixture.get(SalePriceRepository);
    accounts = new TestAccounts(app, created.moduleFixture, EMAIL_DOMAIN);
    admin = await accounts.create('ADMIN');
    catalog = new CatalogFixtures(app, prisma, admin.token, CODE_PREFIX);
  });

  afterAll(async () => {
    const orderIds = (await prisma.order.findMany({ where: { contactPhone: { startsWith: PHONE_PREFIX } }, select: { id: true } })).map(
      ({ id }) => id,
    );
    await prisma.inventoryMovement.deleteMany({ where: { orderId: { in: orderIds } } });
    await prisma.awaitingDispatchItem.deleteMany({ where: { orderId: { in: orderIds } } });
    await prisma.orderItem.deleteMany({ where: { orderId: { in: orderIds } } });
    await prisma.codCollection.deleteMany({ where: { orderId: { in: orderIds } } });
    await prisma.orderFlag.deleteMany({ where: { orderId: { in: orderIds } } });
    await prisma.order.deleteMany({ where: { id: { in: orderIds } } });
    await prisma.idempotencyKey.deleteMany({ where: { key: { startsWith: IDEMPOTENCY_PREFIX } } });
    await prisma.checkoutQuote.deleteMany({ where: { id: { in: quoteIds } } });
    await catalog.cleanup();
    await accounts.cleanup();
    await app.close();
  });

  const server = () => app.getHttpServer();

  /** Hai Biến thể của một Sản phẩm, trả theo `id` tăng dần. */
  async function twoVariants(stock = 10): Promise<{ productId: string; low: string; high: string }> {
    const productId = await catalog.activeProduct();
    const ids = [await catalog.variant(productId, { stock }), await catalog.variant(productId, { stock })].sort();
    return { productId, low: ids[0], high: ids[1] };
  }

  /** Giữ khoá dòng `id` trong một giao dịch riêng cho tới khi gọi hàm trả về. */
  async function holdRowLock(id: string): Promise<() => Promise<void>> {
    let release!: () => void;
    const released = new Promise<void>((resolve) => (release = resolve));
    let locked!: () => void;
    const isLocked = new Promise<void>((resolve) => (locked = resolve));
    const tx = prisma.$transaction(
      async (client) => {
        await client.$queryRaw`SELECT id FROM product_variants WHERE id = ${id}::uuid FOR UPDATE`;
        locked();
        await released;
      },
      { timeout: 20_000 },
    );
    await isLocked;
    return async () => {
      release();
      await tx;
    };
  }

  async function waitForLockWait(): Promise<void> {
    for (let i = 0; i < 100; i++) {
      const [{ waiting }] = await prisma.$queryRaw<{ waiting: bigint }[]>`SELECT count(*) AS waiting FROM pg_locks WHERE NOT granted`;
      if (waiting > 0n) return;
      await new Promise((resolve) => setTimeout(resolve, 50));
    }
    throw new Error('lockVariants never waited for the held row lock');
  }

  /** `true` khi lấy được khoá dòng ngay (không giao dịch nào khác đang giữ nó). */
  async function lockableNow(id: string): Promise<boolean> {
    try {
      await prisma.$transaction(async (client) => {
        await client.$queryRaw`SELECT id FROM product_variants WHERE id = ${id}::uuid FOR UPDATE NOWAIT`;
      });
      return true;
    } catch {
      return false;
    }
  }

  it('lockVariants waits on the held lower id before it holds the higher id [TC-LOCK-001]', async () => {
    const { low, high } = await twoVariants();
    const releaseLow = await holdRowLock(low);

    // Quét tuần tự: thứ tự khoá không còn nhờ index chính, chỉ còn `ORDER BY id` giữ thứ tự.
    const locking = runner.run(async () => {
      await txHost.tx.$executeRawUnsafe('SET LOCAL enable_indexscan = off');
      await txHost.tx.$executeRawUnsafe('SET LOCAL enable_bitmapscan = off');
      await salePrices.lockVariants([high, low]);
    });
    await waitForLockWait();

    const highFree = await lockableNow(high);
    await releaseLow();
    await locking;

    expect(highFree).toBe(true);
  });

  it('sale prices on two variants and COD orders with both in reverse order run together without a deadlock [TC-LOCK-002]', async () => {
    const { productId, low, high } = await twoVariants();
    const rounds = 5;
    const quotes: { quoteId: string; token: string }[] = [];
    for (let i = 0; i < rounds; i++) {
      const { token } = await accounts.create('CUSTOMER');
      const res = await request(server())
        .post('/api/v1/checkout/quote')
        .set('Authorization', `Bearer ${token}`)
        .send({
          items: [
            { variantId: high, quantity: 1 },
            { variantId: low, quantity: 1 },
          ],
          contactName: 'Lock Order',
          contactPhone: `${PHONE_PREFIX}${String(1000 + i)}`,
          shippingProvinceCode: '79',
          shippingWardCode: '26740',
          shippingAddress: '1 Le Loi',
        })
        .expect(201);
      quoteIds.push(res.body.quoteId as string);
      quotes.push({ quoteId: res.body.quoteId as string, token });
    }

    const results = await Promise.all(
      quotes.flatMap(({ quoteId, token }, i) => {
        // Giá khuyến mãi bắt đầu trong tương lai: không đổi giá áp dụng, nên đơn vẫn khớp Tính thử.
        const startsAt = Date.now() + (i + 1) * DAY_MS;
        return [
          request(server())
            .post(`/api/v1/admin/products/${productId}/sale-prices`)
            .set('Authorization', `Bearer ${admin.token}`)
            .send({
              variantIds: [high, low],
              price: 120_000,
              startsAt: new Date(startsAt).toISOString(),
              endsAt: new Date(startsAt + DAY_MS / 2).toISOString(),
            }),
          request(server())
            .post('/api/v1/checkout/orders/COD')
            .set('Authorization', `Bearer ${token}`)
            .set('Idempotency-Key', `${IDEMPOTENCY_PREFIX}${randomUUID()}`)
            .send({ quoteId }),
        ];
      }),
    );

    expect(results.map((res) => res.status)).toEqual(Array.from({ length: rounds * 2 }, () => 201));
    expect(await prisma.salePrice.count({ where: { variantId: { in: [low, high] } } })).toBe(rounds * 2);
    expect(await prisma.orderItem.count({ where: { variantId: { in: [low, high] } } })).toBe(rounds * 2);
  });
});
