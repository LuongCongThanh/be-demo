import { randomUUID } from 'node:crypto';
import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { PrismaService } from '#src/infrastructure/database/prisma.service.js';
import { newOrderNumber } from '#src/modules/checkout/models/checkout-input.js';
import { OrderNumberGenerator } from '#src/modules/checkout/services/contracts/order-number.port.js';
import { CatalogFixtures } from '../support/catalog-fixtures.js';
import { createTestApp } from '../support/create-test-app.js';
import { TestAccounts, type TestAccount } from '../support/test-accounts.js';
import { VoucherFixtures } from '../support/voucher-fixtures.js';

const EMAIL_DOMAIN = '@checkout-order-number.e2e-test.local';
const CODE_PREFIX = 'E2ON';
const PHONE_PREFIX = '0999444';
const IDEMPOTENCY_PREFIX = 'checkout-order-number-e2e-';

/** Trả lần lượt các Mã đơn spec xếp sẵn, hết hàng thì sinh ngẫu nhiên như thật. */
class QueuedOrderNumbers extends OrderNumberGenerator {
  readonly queue: string[] = [];
  next(): string {
    return this.queue.shift() ?? newOrderNumber(new Date());
  }
}

/** BR-ORD-03, 04-data-flows §7: Mã đơn trùng được sinh lại trong cùng request, tối đa 3 lần (Ticket 55). */
describe('Checkout — order number collision retry (e2e)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let accounts: TestAccounts;
  let catalog: CatalogFixtures;
  let vouchers: VoucherFixtures;
  let admin: TestAccount;
  const orderNumbers = new QueuedOrderNumbers();
  const quoteIds: string[] = [];

  beforeAll(async () => {
    const created = await createTestApp({ orderNumberGenerator: orderNumbers });
    app = created.app;
    prisma = created.moduleFixture.get(PrismaService);
    accounts = new TestAccounts(app, created.moduleFixture, EMAIL_DOMAIN);
    admin = await accounts.create('ADMIN');
    catalog = new CatalogFixtures(app, prisma, admin.token, CODE_PREFIX);
    vouchers = new VoucherFixtures(prisma, CODE_PREFIX);
  });

  afterAll(async () => {
    const orderIds = (await prisma.order.findMany({ where: { contactPhone: { startsWith: PHONE_PREFIX } }, select: { id: true } })).map(
      ({ id }) => id,
    );
    await prisma.inventoryMovement.deleteMany({ where: { orderId: { in: orderIds } } });
    await prisma.awaitingDispatchItem.deleteMany({ where: { orderId: { in: orderIds } } });
    await prisma.voucherUsage.deleteMany({ where: { orderId: { in: orderIds } } });
    await vouchers.cleanup();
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

  async function variant(): Promise<string> {
    return catalog.variant(await catalog.activeProduct(), { stock: 10, price: 150_000 });
  }

  /** Tính thử của một Khách hàng mới, có Voucher; trả quote, token và Idempotency-Key cho lần đặt. */
  async function quote(variantId: string, voucherCode: string) {
    const { token } = await accounts.create('CUSTOMER');
    const res = await request(server())
      .post('/api/v1/checkout/quote')
      .set('Authorization', `Bearer ${token}`)
      .send({
        items: [{ variantId, quantity: 1 }],
        contactName: 'Order Number',
        contactPhone: `${PHONE_PREFIX}${String(Math.floor(Math.random() * 9000) + 1000)}`,
        shippingProvinceCode: '79',
        shippingWardCode: '26740',
        shippingAddress: '1 Le Loi',
        voucherCode,
      })
      .expect(201);
    const quoteId = res.body.quoteId as string;
    quoteIds.push(quoteId);
    return { quoteId, token, key: `${IDEMPOTENCY_PREFIX}${randomUUID()}` };
  }

  const place = ({ quoteId, token, key }: { quoteId: string; token: string; key: string }) =>
    request(server()).post('/api/v1/checkout/orders/COD').set('Authorization', `Bearer ${token}`).set('Idempotency-Key', key).send({ quoteId });

  /** Mã đơn của một đơn đã có trong DB. */
  async function existingOrderNumber(): Promise<string> {
    const variantId = await variant();
    const voucher = await vouchers.create(admin.id);
    const placed = await place(await quote(variantId, voucher.code)).expect(201);
    return placed.body.orderNumber as string;
  }

  it('BR-ORD-03: the first order number collides with an existing order: 201 with another number, one row each [TC-ORDNO-004]', async () => {
    const taken = await existingOrderNumber();
    const variantId = await variant();
    const voucher = await vouchers.create(admin.id);
    const q = await quote(variantId, voucher.code);
    orderNumbers.queue.push(taken);

    const res = await place(q).expect(201);

    expect(res.body.orderNumber).not.toBe(taken);
    const order = await prisma.order.findUniqueOrThrow({ where: { quoteId: q.quoteId } });
    expect(order.orderNumber).toBe(res.body.orderNumber);
    expect(await prisma.order.count({ where: { quoteId: q.quoteId } })).toBe(1);
    expect(await prisma.voucherUsage.count({ where: { voucherId: voucher.id } })).toBe(1);
    expect(await prisma.awaitingDispatchItem.count({ where: { orderId: order.id } })).toBe(1);
    expect(await prisma.idempotencyKey.count({ where: { key: q.key } })).toBe(1);
    expect((await prisma.inventory.findUniqueOrThrow({ where: { variantId } })).quantity).toBe(9);
  });

  it('BR-ORD-03: three collisions: 500 and no order, awaiting line, voucher usage or stock change [TC-ORDNO-005]', async () => {
    const taken = await existingOrderNumber();
    const variantId = await variant();
    const voucher = await vouchers.create(admin.id);
    const q = await quote(variantId, voucher.code);
    orderNumbers.queue.push(taken, taken, taken);

    await place(q).expect(500);

    expect(orderNumbers.queue).toEqual([]);
    expect(await prisma.order.count({ where: { quoteId: q.quoteId } })).toBe(0);
    expect(await prisma.awaitingDispatchItem.count({ where: { variantId } })).toBe(0);
    expect(await prisma.voucherUsage.count({ where: { voucherId: voucher.id } })).toBe(0);
    expect((await prisma.voucher.findUniqueOrThrow({ where: { id: voucher.id } })).usedCount).toBe(0);
    expect(await prisma.idempotencyKey.count({ where: { key: q.key } })).toBe(0);
    expect((await prisma.inventory.findUniqueOrThrow({ where: { variantId } })).quantity).toBe(10);
  });
});
