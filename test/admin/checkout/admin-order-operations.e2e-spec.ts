import { randomUUID } from 'node:crypto';
import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { OrderFlagType, OrderStatus } from '#src/generated/prisma/enums.js';
import { PrismaService } from '#src/infrastructure/database/prisma.service.js';
import { CatalogFixtures } from '../../support/catalog-fixtures.js';
import { CodOrderFixtures } from '../../support/cod-order-fixtures.js';
import { createTestApp } from '../../support/create-test-app.js';
import { TestAccounts, type TestAccount } from '../../support/test-accounts.js';
import { VoucherFixtures } from '../../support/voucher-fixtures.js';

const TEST_EMAIL_DOMAIN = '@admin-order-operations.e2e-test.local';
const TEST_CODE_PREFIX = 'E2OP';
const PHONE_PREFIX = '0999033';

/** Cờ, huỷ khi Vận đơn gặp sự cố (T14) và sửa thông tin giao hàng của Staff (Ticket 33). Worker ở `test/system/`. */
describe('Admin — order operations (e2e)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let accounts: TestAccounts;
  let catalog: CatalogFixtures;
  let vouchers: VoucherFixtures;
  let orders: CodOrderFixtures;
  let admin: TestAccount;
  let staff: TestAccount;
  let buyer: TestAccount;
  let variantId: string;

  beforeAll(async () => {
    const created = await createTestApp();
    app = created.app;
    prisma = created.moduleFixture.get(PrismaService);
    accounts = new TestAccounts(app, created.moduleFixture, TEST_EMAIL_DOMAIN);
    admin = await accounts.create('ADMIN');
    staff = await accounts.create('STAFF');
    buyer = await accounts.create('CUSTOMER');
    catalog = new CatalogFixtures(app, prisma, admin.token, TEST_CODE_PREFIX);
    vouchers = new VoucherFixtures(prisma, TEST_CODE_PREFIX);
    orders = new CodOrderFixtures(app, prisma, PHONE_PREFIX);
    variantId = await catalog.variant(await catalog.activeProduct(await catalog.category()), { price: 150_000, stock: 50 });
  });

  afterAll(async () => {
    await orders.cleanup();
    await vouchers.cleanup();
    await catalog.cleanup();
    await accounts.cleanup();
    await app.close();
  });

  const auth = (token: string) => ({ Authorization: `Bearer ${token}` });
  const post = (path: string, body: object = {}, token = staff.token) =>
    request(app.getHttpServer()).post(`/api/v1/admin/orders/${path}`).set(auth(token)).send(body);
  const detail = async (orderId: string) =>
    (await request(app.getHttpServer()).get(`/api/v1/admin/orders/${orderId}`).set(auth(staff.token)).expect(200)).body;
  const auditOf = (orderId: string) =>
    prisma.auditLog.findMany({ where: { entityType: 'order', entityId: orderId }, orderBy: [{ createdAt: 'asc' }, { id: 'asc' }] });

  /** Đơn COD mới, bỏ Cờ Phí ship dự phòng của môi trường test để mỗi test tự đặt Cờ. */
  async function order(status: OrderStatus = 'PLACED', options: { voucherCode?: string; phone?: string } = {}) {
    const placed = await orders.place(buyer.token, [{ variantId, quantity: 2 }], options);
    await prisma.orderFlag.deleteMany({ where: { orderId: placed.id } });
    if (status !== 'PLACED') await prisma.order.update({ where: { id: placed.id }, data: { status } });
    return placed;
  }
  const flag = (orderId: string, type: OrderFlagType, details: object = {}) => prisma.orderFlag.create({ data: { orderId, type, details } });

  describe('flags', () => {
    const idsWithFlag = async (type: string) =>
      (
        await request(app.getHttpServer()).get(`/api/v1/admin/orders?customerId=${buyer.id}&flag=${type}`).set(auth(staff.token)).expect(200)
      ).body.data.map((row: { id: string }) => row.id);

    it('US-601 AC2: the list filters orders by the type of an open flag and the detail shows it [TC-SOPS-001]', async () => {
      const failed = await order();
      const exception = await order('SHIPPING');
      const plain = await order();
      const created = await flag(failed.id, 'SHIPMENT_CREATION_FAILED', { error: 'PHONE_INVALID' });
      await flag(exception.id, 'SHIPMENT_EXCEPTION', { ghnStatus: 'lost' });
      await prisma.orderFlag.create({ data: { orderId: plain.id, type: 'SHIPMENT_EXCEPTION', resolvedAt: new Date(), resolvedById: staff.id } });

      expect(await idsWithFlag('SHIPMENT_CREATION_FAILED')).toEqual([failed.id]);
      expect(await idsWithFlag('SHIPMENT_EXCEPTION')).toEqual([exception.id]);
      expect(await idsWithFlag('AMOUNT_MISMATCH')).toEqual([]);
      expect((await detail(failed.id)).openFlags).toEqual([
        { id: created.id, type: 'SHIPMENT_CREATION_FAILED', details: { error: 'PHONE_INVALID' }, createdAt: created.createdAt.toISOString() },
      ]);
      expect((await detail(plain.id)).openFlags).toEqual([]);
      await request(app.getHttpServer()).get('/api/v1/admin/orders?flag=UNKNOWN').set(auth(staff.token)).expect(400);
    });

    it('US-601 AC2: Staff resolves a flag; the row keeps who and when and the order leaves the filter [TC-SOPS-002]', async () => {
      const placed = await order();
      const { id } = await flag(placed.id, 'UNEXPECTED_PAYMENT');

      const res = await post(`${placed.id}/flags/${id}/resolve`).expect(200);

      expect(res.body).toMatchObject({ id: placed.id, openFlags: [] });
      expect(await prisma.orderFlag.findUniqueOrThrow({ where: { id } })).toMatchObject({ resolvedById: staff.id, resolvedAt: expect.any(Date) });
      expect(await idsWithFlag('UNEXPECTED_PAYMENT')).toEqual([]);
    });

    it('US-601 AC2: a bad id is 400, no token 401, a Customer 403, a flag of another order 404, a resolved flag 409 [TC-SOPS-003]', async () => {
      const placed = await order();
      const other = await order();
      const { id } = await flag(placed.id, 'SHIPPING_FEE_FALLBACK');

      await post(`${placed.id}/flags/not-a-uuid/resolve`).expect(400);
      await request(app.getHttpServer()).post(`/api/v1/admin/orders/${placed.id}/flags/${id}/resolve`).expect(401);
      await post(`${placed.id}/flags/${id}/resolve`, {}, buyer.token).expect(403);
      await post(`${other.id}/flags/${id}/resolve`).expect(404);
      await post(`${randomUUID()}/flags/${id}/resolve`).expect(404);
      expect((await prisma.orderFlag.findUniqueOrThrow({ where: { id } })).resolvedAt).toBeNull();

      await post(`${placed.id}/flags/${id}/resolve`).expect(200);
      expect((await post(`${placed.id}/flags/${id}/resolve`).expect(409)).body).toMatchObject({ code: 'flag_already_resolved' });
      expect(await auditOf(placed.id)).toHaveLength(1);
    });
  });

  describe('POST /admin/orders/:id/cancel while shipping (T14)', () => {
    it.each(['NOT_LEFT_WAREHOUSE', 'LOST_OR_DAMAGED'] as const)(
      'T14, BR-SHP-08, BR-VCH-08: goods %s cancels the order, keeps stock and the voucher use, and closes the flag [TC-SOPS-006]',
      async (goods) => {
        const voucher = await vouchers.create(admin.id);
        const placed = await order('SHIPPING', { voucherCode: voucher.code });
        const { id: flagId } = await flag(placed.id, 'SHIPMENT_EXCEPTION', { ghnStatus: 'lost' });
        // T10 đã xoá Hàng chờ xuất.
        await prisma.awaitingDispatchItem.deleteMany({ where: { orderId: placed.id } });
        const stock = await prisma.inventory.findUniqueOrThrow({ where: { variantId } });
        expect((await detail(placed.id)).allowedActions).toEqual(['CANCEL']);

        const res = await post(`${placed.id}/cancel`, { reason: 'GHN báo mất', goods }).expect(200);

        expect(res.body).toMatchObject({ status: 'CANCELLED', goodsAtCancel: goods, openFlags: [], allowedActions: [] });
        expect(res.body.statusHistory.at(-1)).toMatchObject({ transition: 'T14', actorType: 'STAFF', reason: 'GHN báo mất' });
        expect((await prisma.codCollection.findUniqueOrThrow({ where: { orderId: placed.id } })).status).toBe('CANCELLED');
        expect((await prisma.inventory.findUniqueOrThrow({ where: { variantId } })).quantity).toBe(stock.quantity);
        expect(await prisma.inventoryMovement.count({ where: { orderId: placed.id, type: 'CANCEL_RESTOCK' } })).toBe(0);
        expect((await prisma.voucher.findUniqueOrThrow({ where: { id: voucher.id } })).usedCount).toBe(1);
        expect((await prisma.voucherUsage.findFirstOrThrow({ where: { orderId: placed.id } })).releasedAt).toBeNull();
        expect(await prisma.orderFlag.findUniqueOrThrow({ where: { id: flagId } })).toMatchObject({ resolvedById: staff.id });
      },
    );

    it('T14, US-609 AC2–AC4: no goods, an unknown value or no reason is 400, no open exception 409; goods before shipping is 400 [TC-SOPS-007]', async () => {
      const placed = await order('SHIPPING');
      const body = { reason: 'r', goods: 'LOST_OR_DAMAGED' };
      expect((await post(`${placed.id}/cancel`, body).expect(409)).body).toMatchObject({ code: 'invalid_transition' });
      expect((await detail(placed.id)).allowedActions).toEqual([]);

      const { id: flagId } = await flag(placed.id, 'SHIPMENT_EXCEPTION', { ghnStatus: 'lost' });
      await post(`${placed.id}/cancel`, { reason: 'r' }).expect(400);
      await post(`${placed.id}/cancel`, { reason: 'r', goods: 'SOMEWHERE' }).expect(400);
      await post(`${placed.id}/cancel`, { goods: 'LOST_OR_DAMAGED' }).expect(400);
      await request(app.getHttpServer()).post(`/api/v1/admin/orders/${placed.id}/cancel`).send(body).expect(401);
      await post(`${placed.id}/cancel`, body, buyer.token).expect(403);
      await post(`${randomUUID()}/cancel`, body).expect(404);

      await post(`${placed.id}/flags/${flagId}/resolve`).expect(200);
      await post(`${placed.id}/cancel`, body).expect(409);
      expect(await prisma.order.findUniqueOrThrow({ where: { id: placed.id } })).toMatchObject({ status: 'SHIPPING', goodsAtCancel: null });
      expect((await prisma.codCollection.findUniqueOrThrow({ where: { orderId: placed.id } })).status).toBe('PENDING');

      const packing = await order('PACKING');
      await post(`${packing.id}/cancel`, body).expect(400);
      expect((await prisma.order.findUniqueOrThrow({ where: { id: packing.id } })).status).toBe('PACKING');
    });
  });

  describe('PATCH /admin/orders/:id/contact', () => {
    const patch = (orderId: string, body: object, token = staff.token) =>
      request(app.getHttpServer()).patch(`/api/v1/admin/orders/${orderId}/contact`).set(auth(token)).send(body);
    const contactOf = (orderId: string) =>
      prisma.order.findUniqueOrThrow({ where: { id: orderId }, select: { contactName: true, contactPhone: true, shippingAddress: true } });

    it.each(['PLACED', 'CONFIRMED', 'PACKING'] as const)(
      'BR-ORD-10, US-610 AC1: Staff corrects the contact of a %s order and nothing else changes [TC-SOPS-012]',
      async (status) => {
        const placed = await order(status);
        const before = await prisma.order.findUniqueOrThrow({ where: { id: placed.id } });
        const phone = orders.phone();

        const res = await patch(placed.id, { contactName: ' Tran Thi B ', contactPhone: phone, shippingAddress: '45 Le Loi' }).expect(200);

        const changed = { contactName: 'Tran Thi B', contactPhone: phone, shippingAddress: '45 Le Loi' };
        expect(res.body).toMatchObject({ id: placed.id, status, ...changed });
        expect(await prisma.order.findUniqueOrThrow({ where: { id: placed.id } })).toEqual({
          ...before,
          ...changed,
          updatedAt: expect.any(Date),
        });
      },
    );

    it('BR-ORD-10.1: an order whose shipment creation failed can be corrected before it is handed over again [TC-SOPS-012]', async () => {
      const placed = await order('PACKING');
      await prisma.shipment.create({ data: { orderId: placed.id, status: 'CREATION_FAILED', codAmount: 0n, lastError: 'PHONE_INVALID' } });
      await patch(placed.id, { shippingAddress: '45 Le Loi' }).expect(200);
    });

    it('BR-ORD-10.2, US-610 AC2: province, ward, items, money, an empty body and bad values are 400; 401, 403, 404 [TC-SOPS-013]', async () => {
      const placed = await order();
      const before = await contactOf(placed.id);
      for (const body of [
        {},
        { contactName: 'B', shippingProvinceCode: '01' },
        { contactName: 'B', shippingWardCode: '00004' },
        { contactName: 'B', items: [] },
        { contactName: 'B', total: 1 },
        { contactName: 'B', contactEmail: 'b@example.com' },
        { contactName: '   ' },
        { contactName: null },
        { contactPhone: '12345' },
        { shippingAddress: 'x'.repeat(501) },
      ]) {
        await patch(placed.id, body).expect(400);
      }
      await patch('not-a-uuid', { contactName: 'B' }).expect(400);
      await request(app.getHttpServer()).patch(`/api/v1/admin/orders/${placed.id}/contact`).send({ contactName: 'B' }).expect(401);
      await patch(placed.id, { contactName: 'B' }, buyer.token).expect(403);
      await patch(randomUUID(), { contactName: 'B' }).expect(404);
      expect(await contactOf(placed.id)).toEqual(before);
      expect(await auditOf(placed.id)).toEqual([]);
    });

    it('BR-ORD-10.1, US-610 AC1: past packing is 409 contact_not_editable, a shipment in progress is 409 shipment_in_progress; nothing changes [TC-SOPS-014]', async () => {
      const shipping = await order('SHIPPING');
      const handedOver = await order('PACKING');
      await post(`${handedOver.id}/hand-over`).expect(202);
      const before = [await contactOf(shipping.id), await contactOf(handedOver.id)];

      expect((await patch(shipping.id, { contactName: 'B' }).expect(409)).body).toMatchObject({ code: 'contact_not_editable' });
      expect((await patch(handedOver.id, { contactName: 'B' }).expect(409)).body).toMatchObject({ code: 'shipment_in_progress' });

      expect([await contactOf(shipping.id), await contactOf(handedOver.id)]).toEqual(before);
      expect(await prisma.auditLog.count({ where: { entityId: { in: [shipping.id, handedOver.id] }, action: 'order.contact-update' } })).toBe(0);
    });

    it('BR-VCH-07, BR-ORD-10.5, US-610 AC4: after the phone changes from A to B the voucher use still counts for A, not for B [TC-SOPS-015]', async () => {
      const voucher = await vouchers.create(admin.id, { perBuyerLimit: 1 });
      const [phoneA, phoneB] = [orders.phone(), orders.phone()];
      const placed = await order('PLACED', { voucherCode: voucher.code, phone: phoneA });
      await patch(placed.id, { contactPhone: phoneB }).expect(200);
      const other = await accounts.create('CUSTOMER');
      const quote = (contactPhone: string) =>
        request(app.getHttpServer())
          .post('/api/v1/checkout/quote')
          .set(auth(other.token))
          .send({
            items: [{ variantId, quantity: 1 }],
            contactName: 'Other',
            contactPhone,
            shippingProvinceCode: '79',
            shippingWardCode: '26740',
            shippingAddress: '1 Le Loi',
            voucherCode: voucher.code,
          });

      expect((await quote(phoneA)).status).toBe(400);
      await orders.place(other.token, [{ variantId, quantity: 1 }], { voucherCode: voucher.code, phone: phoneB });
      expect(await prisma.voucherUsage.findFirstOrThrow({ where: { orderId: placed.id } })).toMatchObject({ phone: phoneA });
    });

    it('US-610 AC5, BR-ORD-10.3: each edit adds one audit row with the changed fields; repeating it adds none [TC-SOPS-016]', async () => {
      const placed = await order();
      const { contactName, shippingAddress } = await contactOf(placed.id);
      await patch(placed.id, { contactName: 'B' }).expect(200);
      await patch(placed.id, { contactName: 'B' }).expect(200);
      await patch(placed.id, { contactName: 'B', shippingAddress: '45 Le Loi' }).expect(200);

      const rows = await auditOf(placed.id);
      expect(rows.map(({ action, actorUserId, before, after }) => ({ action, actorUserId, before, after }))).toEqual([
        { action: 'order.contact-update', actorUserId: staff.id, before: { contactName }, after: { contactName: 'B' } },
        { action: 'order.contact-update', actorUserId: staff.id, before: { shippingAddress }, after: { shippingAddress: '45 Le Loi' } },
      ]);
    });
  });

  it('US-601 AC2, US-609, US-610 AC5: resolving a flag, a T14 cancel and a contact edit each leave an audit row with actor, before and after [TC-SOPS-005]', async () => {
    const placed = await order('PACKING');
    const { contactName } = await prisma.order.findUniqueOrThrow({ where: { id: placed.id } });
    const { id: flagId } = await flag(placed.id, 'SHIPPING_FEE_FALLBACK');
    await request(app.getHttpServer())
      .patch(`/api/v1/admin/orders/${placed.id}/contact`)
      .set(auth(staff.token))
      .send({ contactName: 'B' })
      .expect(200);
    await post(`${placed.id}/flags/${flagId}/resolve`, {}, admin.token).expect(200);
    await prisma.order.update({ where: { id: placed.id }, data: { status: 'SHIPPING' } });
    await flag(placed.id, 'SHIPMENT_EXCEPTION', { ghnStatus: 'damage' });
    await post(`${placed.id}/cancel`, { reason: 'Hàng hư', goods: 'LOST_OR_DAMAGED' }).expect(200);

    const rows = await auditOf(placed.id);
    expect(rows.map(({ actorUserId, action, before, after, reason }) => ({ actorUserId, action, before, after, reason }))).toEqual([
      { actorUserId: staff.id, action: 'order.contact-update', before: { contactName }, after: { contactName: 'B' }, reason: null },
      {
        actorUserId: admin.id,
        action: 'order.flag-resolve',
        before: { flagId, type: 'SHIPPING_FEE_FALLBACK', resolvedAt: null },
        after: { flagId, type: 'SHIPPING_FEE_FALLBACK', resolvedAt: expect.any(String) },
        reason: null,
      },
      {
        actorUserId: staff.id,
        action: 'order.cancel',
        before: { status: 'SHIPPING' },
        after: { status: 'CANCELLED', goodsAtCancel: 'LOST_OR_DAMAGED' },
        reason: 'Hàng hư',
      },
    ]);
  });
});
