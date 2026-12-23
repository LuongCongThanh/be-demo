import { randomUUID } from 'node:crypto';
import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { PrismaService } from '#src/infrastructure/database/prisma.service.js';
import { IdempotencyStore } from '#src/infrastructure/idempotency/idempotency.port.js';
import { PaymentService } from '#src/modules/payment/services/payment.service.js';
import { CatalogFixtures } from '../support/catalog-fixtures.js';
import { CodOrderFixtures } from '../support/cod-order-fixtures.js';
import { createTestApp } from '../support/create-test-app.js';
import { TestAccounts, type TestAccount } from '../support/test-accounts.js';
import { VoucherFixtures } from '../support/voucher-fixtures.js';

const EMAIL_DOMAIN = '@cod-receivable-rollback.e2e-test.local';
const CODE_PREFIX = 'E2CRB';
const PHONE_PREFIX = '0999129';

class FailAfterReceivable extends Error {}

/**
 * Khoản thu COD đi cùng giao dịch của đơn trên đường thật (Ticket 126): đặt đơn lỗi sau khi ghi khoản thu thì không còn
 * gì (AC07), huỷ đơn thiếu khoản thu thì 500 và đơn giữ nguyên (Q7).
 */
describe('COD receivable rollback with the order (system)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let accounts: TestAccounts;
  let catalog: CatalogFixtures;
  let vouchers: VoucherFixtures;
  let orders: CodOrderFixtures;
  let admin: TestAccount;
  const quoteIds: string[] = [];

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

  afterEach(() => {
    vi.restoreAllMocks();
  });

  afterAll(async () => {
    await orders.cleanup();
    await prisma.checkoutQuote.deleteMany({ where: { id: { in: quoteIds } } });
    await vouchers.cleanup();
    await catalog.cleanup();
    await accounts.cleanup();
    await app.close();
  });

  it('T2 AC07: COD placement that fails after the receivable is written leaves no order, no receivable and the stock as it was [TC-COD-010]', async () => {
    const buyer = await accounts.create('CUSTOMER');
    const variantId = await catalog.variant(await catalog.activeProduct(), { stock: 5 });
    const auth = { Authorization: `Bearer ${buyer.token}` };
    const quote = await request(app.getHttpServer())
      .post('/api/v1/checkout/quote')
      .set(auth)
      .send({
        items: [{ variantId, quantity: 2 }],
        contactName: 'Rollback Test',
        contactPhone: orders.phone(),
        shippingProvinceCode: '79',
        shippingWardCode: '26740',
        shippingAddress: '123 Nguyen Hue',
      })
      .expect(201);
    quoteIds.push(quote.body.quoteId as string);
    // Bước sau `createCodReceivable` trong cùng giao dịch đặt đơn là ghi xong Idempotency-Key: cho nó lỗi một lần.
    const created = vi.spyOn(app.get(PaymentService, { strict: false }), 'createCodReceivable');
    vi.spyOn(app.get(IdempotencyStore, { strict: false }), 'complete').mockRejectedValueOnce(new FailAfterReceivable('fail after receivable'));

    await request(app.getHttpServer())
      .post('/api/v1/checkout/orders/COD')
      .set(auth)
      .set('Idempotency-Key', `${PHONE_PREFIX}-${randomUUID()}`)
      .send({ quoteId: quote.body.quoteId })
      .expect(500);

    expect(created).toHaveBeenCalledOnce();
    const orderId = created.mock.calls[0][0].id;
    expect(await prisma.codCollection.count({ where: { orderId } })).toBe(0);
    expect(await prisma.order.count({ where: { id: orderId } })).toBe(0);
    expect(await prisma.inventory.findUniqueOrThrow({ where: { variantId } })).toMatchObject({ quantity: 5 });
    expect(await prisma.awaitingDispatchItem.count({ where: { orderId } })).toBe(0);
  });

  it('T7, Q7: cancelling a COD order whose receivable is missing is 500 and the order, stock and voucher use stay as they were [TC-COD-011]', async () => {
    const buyer = await accounts.create('CUSTOMER');
    const voucher = await vouchers.create(admin.id);
    const variantId = await catalog.variant(await catalog.activeProduct(), { stock: 10 });
    const placed = await orders.place(buyer.token, [{ variantId, quantity: 3 }], { voucherCode: voucher.code });
    await prisma.codCollection.delete({ where: { orderId: placed.id } });

    await request(app.getHttpServer())
      .post(`/api/v1/orders/${placed.orderNumber}/cancel`)
      .set({ Authorization: `Bearer ${buyer.token}` })
      .expect(500);

    expect(await prisma.order.findUniqueOrThrow({ where: { id: placed.id } })).toMatchObject({ status: 'PLACED' });
    expect(await prisma.inventory.findUniqueOrThrow({ where: { variantId } })).toMatchObject({ quantity: 7 });
    expect(await prisma.awaitingDispatchItem.count({ where: { orderId: placed.id } })).toBe(1);
    expect(await prisma.inventoryMovement.count({ where: { orderId: placed.id, type: 'CANCEL_RESTOCK' } })).toBe(0);
    expect(await prisma.voucher.findUniqueOrThrow({ where: { id: voucher.id } })).toMatchObject({ usedCount: 1 });
    expect(await prisma.voucherUsage.findFirstOrThrow({ where: { orderId: placed.id } })).toMatchObject({ releasedAt: null });
    expect(await prisma.orderStatusHistory.count({ where: { orderId: placed.id } })).toBe(0);
  });
});
