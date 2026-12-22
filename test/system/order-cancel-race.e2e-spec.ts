import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { PrismaService } from '#src/infrastructure/database/prisma.service.js';
import { CatalogFixtures } from '../support/catalog-fixtures.js';
import { CodOrderFixtures } from '../support/cod-order-fixtures.js';
import { createTestApp } from '../support/create-test-app.js';
import { TestAccounts, type TestAccount } from '../support/test-accounts.js';
import { VoucherFixtures } from '../support/voucher-fixtures.js';

const EMAIL_DOMAIN = '@order-cancel-race.e2e-test.local';
const CODE_PREFIX = 'E2OCR';
const PHONE_PREFIX = '0999031';

describe('Order cancel race (system)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let accounts: TestAccounts;
  let catalog: CatalogFixtures;
  let vouchers: VoucherFixtures;
  let orders: CodOrderFixtures;
  let admin: TestAccount;

  beforeAll(async () => {
    const created = await createTestApp();
    app = created.app;
    prisma = created.moduleFixture.get(PrismaService);
    accounts = new TestAccounts(app, created.moduleFixture, EMAIL_DOMAIN);
    admin = await accounts.create('ADMIN');
    catalog = new CatalogFixtures(app, prisma, admin.token, CODE_PREFIX);
    vouchers = new VoucherFixtures(prisma, CODE_PREFIX);
    orders = new CodOrderFixtures(app, prisma, PHONE_PREFIX);
  });

  afterAll(async () => {
    await orders.cleanup();
    await vouchers.cleanup();
    await catalog.cleanup();
    await accounts.cleanup();
    await app.close();
  });

  it('BR-INV-07, BR-VCH-08: concurrent cancels change status, stock, voucher and history exactly once [TC-ORD-007]', async () => {
    const buyer = await accounts.create('CUSTOMER');
    const voucher = await vouchers.create(admin.id);
    const productId = await catalog.activeProduct();
    const variantId = await catalog.variant(productId, { stock: 10 });
    const placed = await orders.place(buyer.token, [{ variantId, quantity: 3 }], { voucherCode: voucher.code });

    const attempts = 4;
    // Mọi request chờ một barrier rồi mới gửi, nên không request nào có lợi thế khởi động (strategy.md, Test đồng thời).
    let release!: () => void;
    const barrier = new Promise<void>((resolve) => (release = resolve));
    const pending = Promise.all(
      Array.from({ length: attempts }, () =>
        barrier.then(() =>
          request(app.getHttpServer())
            .post(`/api/v1/orders/${placed.orderNumber}/cancel`)
            .set({ Authorization: `Bearer ${buyer.token}` }),
        ),
      ),
    );
    release();
    const responses = await pending;

    expect(responses.map(({ status }) => status).sort()).toEqual([200, 409, 409, 409]);
    expect(responses.filter(({ status }) => status === 409).every(({ body }) => body.code === 'invalid_transition')).toBe(true);
    expect(await prisma.order.findUniqueOrThrow({ where: { id: placed.id } })).toMatchObject({ status: 'CANCELLED' });
    expect(await prisma.inventory.findUniqueOrThrow({ where: { variantId } })).toMatchObject({ quantity: 10 });
    expect(await prisma.inventoryMovement.count({ where: { orderId: placed.id, type: 'CANCEL_RESTOCK' } })).toBe(1);
    expect(await prisma.voucher.findUniqueOrThrow({ where: { id: voucher.id } })).toMatchObject({ usedCount: 0 });
    expect(await prisma.orderStatusHistory.count({ where: { orderId: placed.id } })).toBe(1);
    expect(await prisma.awaitingDispatchItem.count({ where: { orderId: placed.id } })).toBe(0);
    expect(await prisma.voucherUsage.findFirstOrThrow({ where: { orderId: placed.id } })).toMatchObject({ releasedAt: expect.any(Date) });
  });
});
