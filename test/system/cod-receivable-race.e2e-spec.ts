import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { PrismaService } from '#src/infrastructure/database/prisma.service.js';
import { TransactionRunner } from '#src/infrastructure/database/transaction-runner.port.js';
import { PaymentService } from '#src/modules/payment/services/payment.service.js';
import { CatalogFixtures } from '../support/catalog-fixtures.js';
import { CodOrderFixtures } from '../support/cod-order-fixtures.js';
import { createTestApp } from '../support/create-test-app.js';
import { TestAccounts, type TestAccount } from '../support/test-accounts.js';

const EMAIL_DOMAIN = '@cod-receivable-race.e2e-test.local';
const CODE_PREFIX = 'E2CRR';
const PHONE_PREFIX = '0999128';

/** Huỷ Khoản thu COD đồng thời (Ticket 126, Q6): khoá dòng `orders` ở checkout, và `UPDATE … WHERE status = 'PENDING'` ở payment. */
describe('COD receivable cancel race (system)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let runner: TransactionRunner;
  let payments: PaymentService;
  let accounts: TestAccounts;
  let catalog: CatalogFixtures;
  let orders: CodOrderFixtures;
  let staff: TestAccount;

  beforeAll(async () => {
    const created = await createTestApp();
    app = created.app;
    prisma = created.moduleFixture.get(PrismaService);
    runner = app.get(TransactionRunner, { strict: false });
    payments = app.get(PaymentService, { strict: false });
    accounts = new TestAccounts(app, created.moduleFixture, EMAIL_DOMAIN);
    const admin = await accounts.create('ADMIN');
    staff = await accounts.create('STAFF');
    catalog = new CatalogFixtures(app, prisma, admin.token, CODE_PREFIX);
    orders = new CodOrderFixtures(app, prisma, PHONE_PREFIX);
  });

  afterAll(async () => {
    await orders.cleanup();
    await catalog.cleanup();
    await accounts.cleanup();
    await app.close();
  });

  /** Mọi lời gọi chờ một barrier rồi mới chạy, nên không lời gọi nào có lợi thế khởi động (strategy.md, Test đồng thời). */
  async function together<T>(calls: (() => Promise<T>)[]): Promise<T[]> {
    let release!: () => void;
    const barrier = new Promise<void>((resolve) => (release = resolve));
    const pending = Promise.all(calls.map((call) => barrier.then(call)));
    release();
    return pending;
  }

  async function placedOrder() {
    const buyer = await accounts.create('CUSTOMER');
    const variantId = await catalog.variant(await catalog.activeProduct(), { stock: 10 });
    return { buyer, placed: await orders.place(buyer.token, [{ variantId, quantity: 1 }]) };
  }

  it('T7, T9: a buyer cancel and a Staff cancel at the same time cancel the COD receivable exactly once [TC-COD-005]', async () => {
    const { buyer, placed } = await placedOrder();

    const responses = await together<request.Response>([
      () =>
        request(app.getHttpServer())
          .post(`/api/v1/orders/${placed.orderNumber}/cancel`)
          .set({ Authorization: `Bearer ${buyer.token}` }),
      () =>
        request(app.getHttpServer())
          .post(`/api/v1/admin/orders/${placed.id}/cancel`)
          .set({ Authorization: `Bearer ${staff.token}` })
          .send({ reason: 'Khách gọi huỷ' }),
    ]);

    expect(responses.map(({ status }) => status).sort()).toEqual([200, 409]);
    expect(await prisma.codCollection.findMany({ where: { orderId: placed.id } })).toEqual([
      expect.objectContaining({ status: 'CANCELLED', collectedAt: null }),
    ]);
    expect(await prisma.orderStatusHistory.count({ where: { orderId: placed.id } })).toBe(1);
  });

  it('T7, T9: two transactions cancelling the same COD receivable at once: exactly one changes it [TC-COD-006]', async () => {
    const { placed } = await placedOrder();

    const results = await together([
      () => runner.run(() => payments.cancelCodReceivable(placed.id)),
      () => runner.run(() => payments.cancelCodReceivable(placed.id)),
    ]);

    expect(results.sort()).toEqual([false, true]);
    expect(await prisma.codCollection.findUniqueOrThrow({ where: { orderId: placed.id } })).toMatchObject({ status: 'CANCELLED' });
  });
});
