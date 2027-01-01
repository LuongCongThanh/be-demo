import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { PrismaService } from '#src/infrastructure/database/prisma.service.js';
import { CatalogFixtures } from '../support/catalog-fixtures.js';
import { CodOrderFixtures } from '../support/cod-order-fixtures.js';
import { createTestApp } from '../support/create-test-app.js';
import { TestAccounts, type TestAccount } from '../support/test-accounts.js';
import { VoucherFixtures } from '../support/voucher-fixtures.js';

const EMAIL_DOMAIN = '@staff-order-race.e2e-test.local';
const CODE_PREFIX = 'E2SOR';
const PHONE_PREFIX = '0999054';

describe('Staff order transition race (system)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let accounts: TestAccounts;
  let catalog: CatalogFixtures;
  let vouchers: VoucherFixtures;
  let orders: CodOrderFixtures;
  let admin: TestAccount;
  let staff: TestAccount;

  beforeAll(async () => {
    const created = await createTestApp();
    app = created.app;
    prisma = created.moduleFixture.get(PrismaService);
    accounts = new TestAccounts(app, created.moduleFixture, EMAIL_DOMAIN);
    admin = await accounts.create('ADMIN');
    staff = await accounts.create('STAFF');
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

  /** Mọi request chờ một barrier rồi mới gửi, nên không request nào có lợi thế khởi động (strategy.md, Test đồng thời). */
  async function together(requests: (() => request.Test)[]) {
    let release!: () => void;
    const barrier = new Promise<void>((resolve) => (release = resolve));
    const pending = Promise.all(requests.map((send) => barrier.then(() => send())));
    release();
    return pending;
  }

  async function placedWithVoucher() {
    const buyer = await accounts.create('CUSTOMER');
    const voucher = await vouchers.create(admin.id);
    const variantId = await catalog.variant(await catalog.activeProduct(), { stock: 10 });
    const placed = await orders.place(buyer.token, [{ variantId, quantity: 3 }], { voucherCode: voucher.code });
    return { placed, variantId, voucherId: voucher.id };
  }

  async function expectSideEffectsOnce(orderId: string, variantId: string, voucherId: string) {
    expect(await prisma.inventory.findUniqueOrThrow({ where: { variantId } })).toMatchObject({ quantity: 10 });
    expect(await prisma.inventoryMovement.count({ where: { orderId, type: 'CANCEL_RESTOCK' } })).toBe(1);
    expect(await prisma.voucher.findUniqueOrThrow({ where: { id: voucherId } })).toMatchObject({ usedCount: 0 });
    expect(await prisma.orderStatusHistory.count({ where: { orderId, toStatus: 'CANCELLED' } })).toBe(1);
  }

  it('BR-INV-07, BR-VCH-08: concurrent Staff cancels change the order, stock and voucher once [TC-SORD-008]', async () => {
    const { placed, variantId, voucherId } = await placedWithVoucher();
    const cancel = () =>
      request(app.getHttpServer())
        .post(`/api/v1/admin/orders/${placed.id}/cancel`)
        .set({ Authorization: `Bearer ${staff.token}` })
        .send({ reason: 'race' });

    const responses = await together([cancel, cancel, cancel, cancel]);

    expect(responses.map(({ status }) => status).sort()).toEqual([200, 409, 409, 409]);
    expect(responses.filter(({ status }) => status === 409).every(({ body }) => body.code === 'invalid_transition')).toBe(true);
    await expectSideEffectsOnce(placed.id, variantId, voucherId);
    expect(await prisma.auditLog.count({ where: { entityType: 'order', entityId: placed.id } })).toBe(1);
  });

  it('BR-INV-07, BR-VCH-08: a confirm racing two Staff cancels ends cancelled with side effects once [TC-SORD-008]', async () => {
    const { placed, variantId, voucherId } = await placedWithVoucher();
    const server = app.getHttpServer();
    const asStaff = { Authorization: `Bearer ${staff.token}` };

    const responses = await together([
      () => request(server).post(`/api/v1/admin/orders/${placed.id}/confirm`).set(asStaff),
      () => request(server).post(`/api/v1/admin/orders/${placed.id}/cancel`).set(asStaff).send({ reason: 'race' }),
      () => request(server).post(`/api/v1/admin/orders/${placed.id}/cancel`).set(asStaff).send({ reason: 'race' }),
    ]);

    const statuses = responses.map(({ status }) => status);
    // Cancel luôn thắng một lần: trước hoặc sau confirm, T7 đều hợp lệ từ PLACED và CONFIRMED.
    expect(statuses.filter((status) => status === 200).length).toBeGreaterThanOrEqual(1);
    expect(statuses.every((status) => status === 200 || status === 409)).toBe(true);
    expect(await prisma.order.findUniqueOrThrow({ where: { id: placed.id } })).toMatchObject({ status: 'CANCELLED' });
    await expectSideEffectsOnce(placed.id, variantId, voucherId);
  });

  it('T14: concurrent cancels of a shipping order with an exception apply once and ask GHN once [TC-SOPS-009]', async () => {
    const { placed, variantId, voucherId } = await placedWithVoucher();
    await prisma.order.update({ where: { id: placed.id }, data: { status: 'SHIPPING' } });
    await prisma.orderFlag.create({ data: { orderId: placed.id, type: 'SHIPMENT_EXCEPTION', details: { ghnStatus: 'lost' } } });
    const stock = await prisma.inventory.findUniqueOrThrow({ where: { variantId } });
    const cancel = () =>
      request(app.getHttpServer())
        .post(`/api/v1/admin/orders/${placed.id}/cancel`)
        .set({ Authorization: `Bearer ${staff.token}` })
        .send({ reason: 'race', goods: 'NOT_LEFT_WAREHOUSE' });

    const responses = await together([cancel, cancel, cancel]);

    expect(responses.map(({ status }) => status).sort()).toEqual([200, 409, 409]);
    expect(await prisma.orderStatusHistory.count({ where: { orderId: placed.id, transition: 'T14' } })).toBe(1);
    expect(await prisma.outboxEvent.count({ where: { aggregateId: placed.id, type: 'ordering.order-cancelled' } })).toBe(1);
    expect(await prisma.inventory.findUniqueOrThrow({ where: { variantId } })).toMatchObject({ quantity: stock.quantity });
    expect(await prisma.voucher.findUniqueOrThrow({ where: { id: voucherId } })).toMatchObject({ usedCount: 1 });
  });
});
