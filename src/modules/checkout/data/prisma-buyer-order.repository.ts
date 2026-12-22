import { Inject, Injectable } from '@nestjs/common';
import { TransactionHost } from '@nestjs-cls/transactional';
import type { Prisma } from '#src/generated/prisma/client.js';
import { NEWEST_FIRST, paginate, type Paginated } from '#src/common/pagination/paginate.js';
import type { PrismaTransactionHost } from '#src/infrastructure/database/cls-transaction-runner.js';
import { BuyerOrderRepository } from '#src/modules/checkout/services/contracts/buyer-order.repository.js';
import type {
  BuyerOrderDetail,
  BuyerOrderQuery,
  BuyerOrderSummary,
  LockedOrder,
  NewOrderStatusChange,
} from '#src/modules/checkout/models/buyer-order.model.js';

/** Chi tiết đơn theo bản chụp lúc đặt; `prisma-admin-order.repository.ts` dùng lại. */
export const ORDER_DETAIL_SELECT = {
  orderNumber: true,
  status: true,
  paymentMethod: true,
  placedAt: true,
  contactName: true,
  contactPhone: true,
  contactEmail: true,
  shippingProvinceCode: true,
  shippingWardCode: true,
  shippingAddress: true,
  subtotal: true,
  discountAmount: true,
  shippingFee: true,
  total: true,
  // Mã Voucher đọc từ Tính thử (bảng của checkout), không từ `voucher_usages` của module voucher.
  quote: { select: { input: true } },
  items: {
    orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
    select: {
      productName: true,
      sku: true,
      sizeName: true,
      colorName: true,
      listPrice: true,
      unitPrice: true,
      quantity: true,
      lineTotal: true,
      voucherDiscount: true,
    },
  },
} satisfies Prisma.OrderSelect;

export type OrderDetailRow = Prisma.OrderGetPayload<{ select: typeof ORDER_DETAIL_SELECT }>;

@Injectable()
export class PrismaBuyerOrderRepository extends BuyerOrderRepository {
  constructor(@Inject(TransactionHost) private readonly txHost: PrismaTransactionHost) {
    super();
  }

  async findPageByUser(userId: string, { page, limit, status }: BuyerOrderQuery): Promise<Paginated<BuyerOrderSummary>> {
    const { order } = this.txHost.tx;
    const where: Prisma.OrderWhereInput = { userId, ...(status ? { status } : {}) };
    const result = await paginate(
      page,
      limit,
      (args) =>
        order.findMany({
          where,
          orderBy: [...NEWEST_FIRST],
          select: { orderNumber: true, status: true, paymentMethod: true, total: true, placedAt: true, _count: { select: { items: true } } },
          ...args,
        }),
      () => order.count({ where }),
    );
    return {
      ...result,
      data: result.data.map(({ total, _count, ...row }) => ({ ...row, total: Number(total), itemCount: _count.items })),
    };
  }

  async findByNumberForUser(orderNumber: string, userId: string): Promise<BuyerOrderDetail | null> {
    const row = await this.txHost.tx.order.findFirst({ where: { orderNumber, userId }, select: ORDER_DETAIL_SELECT });
    return row ? toOrderDetail(row) : null;
  }

  async lockByNumberForUser(orderNumber: string, userId: string): Promise<LockedOrder | null> {
    if (!this.txHost.isTransactionActive()) {
      throw new Error('lockByNumberForUser requires an active transaction: call it inside TransactionRunner.run()');
    }
    const rows = await this.txHost.tx.$queryRaw<{ id: string; status: LockedOrder['status']; payment_method: LockedOrder['paymentMethod'] }[]>`
      SELECT id, status, payment_method FROM orders
      WHERE order_number = ${orderNumber} AND user_id = ${userId}::uuid
      FOR UPDATE`;
    const row = rows[0];
    return row ? { id: row.id, status: row.status, paymentMethod: row.payment_method } : null;
  }

  async updateStatusIf(orderId: string, from: LockedOrder['status'], to: LockedOrder['status']): Promise<boolean> {
    const { count } = await this.txHost.tx.order.updateMany({ where: { id: orderId, status: from }, data: { status: to } });
    return count === 1;
  }

  async addStatusChange(change: NewOrderStatusChange): Promise<void> {
    await this.txHost.tx.orderStatusHistory.create({ data: change });
  }
}

export function toOrderDetail({ quote, items, subtotal, discountAmount, shippingFee, total, ...order }: OrderDetailRow): BuyerOrderDetail {
  return {
    ...order,
    subtotal: Number(subtotal),
    discount: Number(discountAmount),
    shippingFee: Number(shippingFee),
    total: Number(total),
    voucherCode: voucherCodeOf(quote?.input),
    items: items.map((item) => ({
      ...item,
      listPrice: Number(item.listPrice),
      unitPrice: Number(item.unitPrice),
      lineTotal: Number(item.lineTotal),
      voucherDiscount: Number(item.voucherDiscount),
    })),
  };
}

function voucherCodeOf(input: Prisma.JsonValue | undefined): string | null {
  if (!input || typeof input !== 'object' || Array.isArray(input)) return null;
  const code = input.voucherCode;
  return typeof code === 'string' && code.length > 0 ? code : null;
}
