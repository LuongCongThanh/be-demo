import { randomUUID } from 'node:crypto';
import type { PrismaService } from '#src/infrastructure/database/prisma.service.js';
import type { ReservationStatus } from '#src/modules/inventory/models/inventory-reservation.model.js';

/** 15 phút sau bây giờ: hạn Giữ hàng của đơn online (BR-INV-05). */
export function inFifteenMinutes(): Date {
  return new Date(Date.now() + 15 * 60_000);
}

/**
 * Đơn online tối thiểu (chỉ để thoả FK `inventory_reservations.order_id`) và Giữ hàng ghi thẳng vào DB cho spec
 * Tồn kho (Ticket 88). Hết hạn kiểm bằng `expiresAt` truyền vào, không sửa timestamp trong DB. `cleanup()` xoá mọi
 * dòng trỏ tới đơn của fixture rồi xoá đơn; gọi trước khi xoá Biến thể.
 */
export class ReservationFixtures {
  private readonly orderIds: string[] = [];

  constructor(
    private readonly prisma: PrismaService,
    private readonly phonePrefix: string,
  ) {}

  /** Đơn `PENDING_PAYMENT` thanh toán online, không có dòng hàng. */
  async order(): Promise<string> {
    const order = await this.prisma.order.create({
      data: {
        orderNumber: `RSV-${randomUUID().slice(0, 13).toUpperCase()}`,
        status: 'PENDING_PAYMENT',
        paymentMethod: 'ONLINE',
        contactName: 'Reservation Test',
        contactPhone: `${this.phonePrefix}${String(Math.floor(Math.random() * 9000) + 1000)}`,
        shippingProvinceCode: '79',
        shippingWardCode: '26740',
        shippingAddress: '1 Le Loi',
        subtotal: 100_000n,
        shippingFee: 0n,
        total: 100_000n,
        totalWeightGrams: 100,
      },
      select: { id: true },
    });
    this.orderIds.push(order.id);
    return order.id;
  }

  /** Một Giữ hàng của một đơn mới (hoặc `orderId`); mặc định `ACTIVE`, hết hạn sau 15 phút. Trả id đơn. */
  async reserve(
    variantId: string,
    quantity: number,
    options: { expiresAt?: Date; status?: ReservationStatus; orderId?: string } = {},
  ): Promise<string> {
    const orderId = options.orderId ?? (await this.order());
    await this.prisma.inventoryReservation.create({
      data: {
        orderId,
        variantId,
        quantity,
        status: options.status ?? 'ACTIVE',
        expiresAt: options.expiresAt ?? inFifteenMinutes(),
      },
    });
    return orderId;
  }

  reservationsOf(orderId: string) {
    return this.prisma.inventoryReservation.findMany({ where: { orderId }, orderBy: { variantId: 'asc' } });
  }

  async cleanup(): Promise<void> {
    const orderId = { in: this.orderIds };
    await this.prisma.inventoryReservation.deleteMany({ where: { orderId } });
    await this.prisma.inventoryMovement.deleteMany({ where: { orderId } });
    await this.prisma.awaitingDispatchItem.deleteMany({ where: { orderId } });
    await this.prisma.orderFlag.deleteMany({ where: { orderId } });
    await this.prisma.order.deleteMany({ where: { id: orderId } });
  }
}
