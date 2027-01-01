import { randomUUID } from 'node:crypto';
import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import type { PrismaService } from '#src/infrastructure/database/prisma.service.js';

export interface PlacedCodOrder {
  id: string;
  orderNumber: string;
}

/**
 * Đặt đơn COD qua API thật (Tính thử rồi đặt) cho Khách hàng có `token`. Số điện thoại liên hệ bắt đầu bằng
 * `phonePrefix` (7 chữ số) để `cleanup()` tìm lại mọi đơn của spec và xoá theo đúng thứ tự khoá ngoại.
 */
export class CodOrderFixtures {
  private readonly quoteIds: string[] = [];

  constructor(
    private readonly app: INestApplication,
    private readonly prisma: PrismaService,
    private readonly phonePrefix: string,
  ) {}

  phone(): string {
    return `${this.phonePrefix}${String(Math.floor(Math.random() * 9000) + 1000)}`;
  }

  async place(token: string, items: { variantId: string; quantity: number }[], options: { voucherCode?: string; phone?: string } = {}) {
    const auth = { Authorization: `Bearer ${token}` };
    const quote = await request(this.app.getHttpServer())
      .post('/api/v1/checkout/quote')
      .set(auth)
      .send({
        items,
        contactName: 'Buyer Orders Test',
        contactPhone: options.phone ?? this.phone(),
        shippingProvinceCode: '79',
        shippingWardCode: '26740',
        shippingAddress: '123 Nguyen Hue',
        ...(options.voucherCode ? { voucherCode: options.voucherCode } : {}),
      })
      .expect(201);
    this.quoteIds.push(quote.body.quoteId as string);
    const placed = await request(this.app.getHttpServer())
      .post('/api/v1/checkout/orders/COD')
      .set(auth)
      .set('Idempotency-Key', `${this.phonePrefix}-${randomUUID()}`)
      .send({ quoteId: quote.body.quoteId })
      .expect(201);
    return { id: placed.body.id as string, orderNumber: placed.body.orderNumber as string } satisfies PlacedCodOrder;
  }

  /** Xoá đơn của spec và mọi dòng trỏ tới chúng. Gọi trước khi xoá Voucher, Biến thể và Tài khoản. */
  async cleanup(): Promise<void> {
    const orders = await this.prisma.order.findMany({ where: { contactPhone: { startsWith: this.phonePrefix } }, select: { id: true } });
    const orderIds = orders.map(({ id }) => id);
    await this.prisma.dataAccessLog.deleteMany({ where: { orderId: { in: orderIds } } });
    await this.prisma.orderStatusHistory.deleteMany({ where: { orderId: { in: orderIds } } });
    await this.prisma.inventoryReservation.deleteMany({ where: { orderId: { in: orderIds } } });
    await this.prisma.inventoryMovement.deleteMany({ where: { orderId: { in: orderIds } } });
    await this.prisma.refund.deleteMany({ where: { orderId: { in: orderIds } } });
    await this.prisma.return.deleteMany({ where: { orderId: { in: orderIds } } });
    await this.prisma.payment.deleteMany({ where: { orderId: { in: orderIds } } });
    await this.prisma.awaitingDispatchItem.deleteMany({ where: { orderId: { in: orderIds } } });
    await this.prisma.voucherUsage.deleteMany({ where: { orderId: { in: orderIds } } });
    await this.prisma.orderItem.deleteMany({ where: { orderId: { in: orderIds } } });
    await this.prisma.codCollection.deleteMany({ where: { orderId: { in: orderIds } } });
    await this.prisma.orderFlag.deleteMany({ where: { orderId: { in: orderIds } } });
    await this.prisma.shipmentEvent.deleteMany({ where: { shipment: { orderId: { in: orderIds } } } });
    await this.prisma.shipment.deleteMany({ where: { orderId: { in: orderIds } } });
    await this.prisma.outboxEvent.deleteMany({ where: { aggregateType: 'order', aggregateId: { in: orderIds } } });
    await this.prisma.order.deleteMany({ where: { id: { in: orderIds } } });
    await this.prisma.idempotencyKey.deleteMany({ where: { scope: 'checkout.place-order', key: { startsWith: `${this.phonePrefix}-` } } });
    await this.prisma.checkoutQuote.deleteMany({ where: { id: { in: this.quoteIds } } });
  }
}
