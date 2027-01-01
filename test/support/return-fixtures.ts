import { randomUUID } from 'node:crypto';
import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import type { PrismaService } from '#src/infrastructure/database/prisma.service.js';
import type { CodOrderFixtures } from './cod-order-fixtures.js';

export interface DeliveredOrderOptions {
  quantity?: number;
  /** Mặc định lúc gọi. */
  deliveredAt?: Date;
  /** Ghi đè bản chụp giá của dòng đơn. */
  line?: { listPrice?: bigint; unitPrice?: bigint; voucherDiscount?: bigint };
  /** Đơn đã thanh toán online thành công số tiền này; không có thì là đơn COD đã thu. */
  paidOnline?: bigint;
}

export interface DeliveredOrder {
  id: string;
  orderNumber: string;
  itemId: string;
  quantity: number;
  paymentId: string | null;
}

/** Đơn Đã giao một dòng và các thao tác Đổi trả của Staff qua API. `CodOrderFixtures.cleanup()` xoá mọi dòng tạo ra. */
export class ReturnFixtures {
  constructor(
    private readonly app: INestApplication,
    private readonly prisma: PrismaService,
    private readonly orders: CodOrderFixtures,
    private readonly tokens: { staff: string; buyer: string },
  ) {}

  call(method: 'get' | 'post' | 'patch', path: string, body: object = {}, token: string | null = this.tokens.staff) {
    const call = request(this.app.getHttpServer())[method](`/api/v1/admin/${path}`);
    if (token) call.set('Authorization', `Bearer ${token}`);
    return method === 'get' ? call : call.send(body);
  }

  async delivered(variantId: string, options: DeliveredOrderOptions = {}): Promise<DeliveredOrder> {
    const quantity = options.quantity ?? 2;
    const { id, orderNumber } = await this.orders.place(this.tokens.buyer, [{ variantId, quantity }]);
    await this.prisma.awaitingDispatchItem.deleteMany({ where: { orderId: id } });
    const item = await this.prisma.orderItem.findFirstOrThrow({ where: { orderId: id } });
    if (options.line) await this.prisma.orderItem.update({ where: { id: item.id }, data: options.line });
    const online = options.paidOnline !== undefined;
    await this.prisma.order.update({
      where: { id },
      data: { status: 'DELIVERED', deliveredAt: options.deliveredAt ?? new Date(), ...(online ? { paymentMethod: 'ONLINE' } : {}) },
    });
    if (!online) {
      await this.prisma.codCollection.update({ where: { orderId: id }, data: { status: 'COLLECTED', collectedAt: new Date() } });
      return { id, orderNumber, itemId: item.id, quantity, paymentId: null };
    }
    await this.prisma.codCollection.deleteMany({ where: { orderId: id } });
    return { id, orderNumber, itemId: item.id, quantity, paymentId: await this.payment(id, options.paidOnline!) };
  }

  /** Thanh toán `SUCCEEDED` seed sẵn (Ticket 29 chưa có luồng đặt đơn online). */
  async payment(orderId: string, amount: bigint): Promise<string> {
    const { id } = await this.prisma.payment.create({
      data: {
        orderId,
        gateway: 'VNPAY',
        gatewayTxnRef: `E2E-${randomUUID()}`,
        amountRequested: amount,
        amountCaptured: amount,
        status: 'SUCCEEDED',
        paymentUrlExpiresAt: new Date(),
        succeededAt: new Date(),
      },
    });
    return id;
  }

  async record(order: DeliveredOrder, quantity = 1, reason = 'DEFECTIVE') {
    const body = { reason, channel: 'HOTLINE', items: [{ orderItemId: order.itemId, quantity }] };
    return (await this.call('post', `orders/${order.id}/returns`, body).expect(201)).body;
  }

  async received(order: DeliveredOrder, quantity = 1, reason = 'DEFECTIVE') {
    const { id } = await this.record(order, quantity, reason);
    return (await this.call('post', `returns/${id}/receive`).expect(200)).body;
  }

  decide(returned: { id: string; items: { id: string }[] }, quantityAccepted: number, restock = true) {
    const items = returned.items.map(({ id }) => ({ returnItemId: id, quantityAccepted, restock }));
    return this.call('post', `returns/${returned.id}/decide`, { items });
  }

  async accepted(order: DeliveredOrder, quantity = 1, restock = true) {
    return (await this.decide(await this.received(order, quantity), quantity, restock).expect(200)).body;
  }

  async stockOf(variantId: string): Promise<number> {
    return (await this.prisma.inventory.findUniqueOrThrow({ where: { variantId } })).quantity;
  }
}
