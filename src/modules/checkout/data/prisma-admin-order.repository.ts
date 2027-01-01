import { Inject, Injectable } from '@nestjs/common';
import { TransactionHost } from '@nestjs-cls/transactional';
import type { Prisma } from '#src/generated/prisma/client.js';
import { NEWEST_FIRST, paginate, type Paginated } from '#src/common/pagination/paginate.js';
import type { PrismaTransactionHost } from '#src/infrastructure/database/cls-transaction-runner.js';
import { AdminOrderRepository } from '#src/modules/checkout/services/contracts/admin-order.repository.js';
import { ORDER_DETAIL_SELECT, toOrderDetail } from '#src/modules/checkout/data/prisma-buyer-order.repository.js';
import type { AdminOrderQuery, AdminOrderRecord, AdminOrderSummary, OrderShipmentSource } from '#src/modules/checkout/models/admin-order.model.js';
import type { LockedOrder, NewOrderStatusChange, OrderStatusEffects } from '#src/modules/checkout/models/buyer-order.model.js';

const SUMMARY_SELECT = {
  id: true,
  orderNumber: true,
  placedAt: true,
  contactName: true,
  contactPhone: true,
  total: true,
  status: true,
  paymentMethod: true,
} satisfies Prisma.OrderSelect;

const RECORD_SELECT = {
  ...ORDER_DETAIL_SELECT,
  id: true,
  userId: true,
  goodsAtCancel: true,
  restockedAt: true,
  items: { ...ORDER_DETAIL_SELECT.items, select: { ...ORDER_DETAIL_SELECT.items.select, id: true } },
  flags: {
    where: { resolvedAt: null },
    orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
    select: { id: true, type: true, details: true, createdAt: true },
  },
  statusHistory: {
    orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
    select: { fromStatus: true, toStatus: true, transition: true, actorType: true, actorUserId: true, reason: true, createdAt: true },
  },
} satisfies Prisma.OrderSelect;

const SHIPMENT_SOURCE_SELECT = {
  id: true,
  orderNumber: true,
  status: true,
  paymentMethod: true,
  total: true,
  contactName: true,
  contactPhone: true,
  shippingProvinceCode: true,
  shippingWardCode: true,
  shippingAddress: true,
  totalWeightGrams: true,
  items: { orderBy: [{ createdAt: 'asc' }, { id: 'asc' }], select: { productName: true, sku: true, quantity: true, unitPrice: true } },
} satisfies Prisma.OrderSelect;

@Injectable()
export class PrismaAdminOrderRepository extends AdminOrderRepository {
  constructor(@Inject(TransactionHost) private readonly txHost: PrismaTransactionHost) {
    super();
  }

  async findPage(query: AdminOrderQuery): Promise<Paginated<AdminOrderSummary>> {
    const { order } = this.txHost.tx;
    const where = toWhere(query);
    const result = await paginate(
      query.page,
      query.limit,
      (args) => order.findMany({ where, orderBy: [...NEWEST_FIRST], select: SUMMARY_SELECT, ...args }),
      () => order.count({ where }),
    );
    return { ...result, data: result.data.map(({ total, ...row }) => ({ ...row, total: Number(total) })) };
  }

  async findById(orderId: string): Promise<AdminOrderRecord | null> {
    const row = await this.txHost.tx.order.findUnique({ where: { id: orderId }, select: RECORD_SELECT });
    if (!row) return null;
    const { id, userId, statusHistory, flags, goodsAtCancel, restockedAt, ...detail } = row;
    const openFlags = flags.map((flag) => ({ ...flag, details: asDetails(flag.details) }));
    const { items, ...order } = toOrderDetail(detail);
    return {
      ...order,
      items: items.map((item, index) => ({ ...item, id: detail.items[index]!.id })),
      id,
      customerId: userId,
      statusHistory,
      openFlags,
      goodsAtCancel,
      restockedAt,
    };
  }

  async findShipmentSource(orderId: string): Promise<OrderShipmentSource | null> {
    const row = await this.txHost.tx.order.findUnique({ where: { id: orderId }, select: SHIPMENT_SOURCE_SELECT });
    if (!row) return null;
    return {
      ...row,
      total: Number(row.total),
      items: row.items.map((item) => ({ ...item, unitPrice: Number(item.unitPrice) })),
    };
  }

  /**
   * SQL thô vì `status` phải là hằng trong câu lệnh: Prisma gửi nó thành tham số ép kiểu, khi đó PostgreSQL không dùng được
   * partial index `orders_returned_to_sender_contact_phone_idx`.
   */
  async countOtherReturnedToSender(contactPhone: string, orderId: string): Promise<number> {
    const rows = await this.txHost.tx.$queryRaw<{ count: number }[]>`
      SELECT COUNT(*)::int AS count FROM orders
      WHERE contact_phone = ${contactPhone} AND status = 'RETURNED_TO_SENDER' AND id <> ${orderId}::uuid`;
    return rows[0]?.count ?? 0;
  }

  async findDeliveredBy(deliveredBy: Date, limit: number, except: string[]): Promise<string[]> {
    const rows = await this.txHost.tx.order.findMany({
      where: { status: 'DELIVERED', deliveredAt: { lte: deliveredBy }, id: { notIn: except } },
      orderBy: [{ deliveredAt: 'asc' }, { id: 'asc' }],
      take: limit,
      select: { id: true },
    });
    return rows.map(({ id }) => id);
  }

  async lockById(orderId: string): Promise<LockedOrder | null> {
    if (!this.txHost.isTransactionActive()) {
      throw new Error('lockById requires an active transaction: call it inside TransactionRunner.run()');
    }
    const rows = await this.txHost.tx.$queryRaw<{ id: string; status: LockedOrder['status']; payment_method: LockedOrder['paymentMethod'] }[]>`
      SELECT id, status, payment_method FROM orders WHERE id = ${orderId}::uuid FOR UPDATE`;
    const row = rows[0];
    return row ? { id: row.id, status: row.status, paymentMethod: row.payment_method } : null;
  }

  async updateStatusIf(orderId: string, from: LockedOrder['status'], to: LockedOrder['status'], changes: OrderStatusEffects = {}): Promise<boolean> {
    const { count } = await this.txHost.tx.order.updateMany({ where: { id: orderId, status: from }, data: { status: to, ...changes } });
    return count === 1;
  }

  async addStatusChange(change: NewOrderStatusChange): Promise<void> {
    await this.txHost.tx.orderStatusHistory.create({ data: change });
  }
}

/** Cùng điều kiện với `isAwaitingRestock`; `AND` để không đè `OR` của `q`. */
const AWAITING_RESTOCK = {
  restockedAt: null,
  AND: [{ OR: [{ status: 'RETURNED_TO_SENDER' }, { status: 'CANCELLED', goodsAtCancel: 'NOT_LEFT_WAREHOUSE' }] }],
} satisfies Prisma.OrderWhereInput;

/** `q` khớp đúng Mã đơn (in hoa, BR-ORD-03) hoặc SĐT liên hệ (lưu sau trim), để dùng unique index và index `contact_phone`. */
function toWhere({ status, paymentMethod, from, to, q, customerId, flag, awaitingRestock }: AdminOrderQuery): Prisma.OrderWhereInput {
  const term = q?.trim();
  return {
    ...(status ? { status } : {}),
    ...(paymentMethod ? { paymentMethod } : {}),
    ...(customerId ? { userId: customerId } : {}),
    ...(flag ? { flags: { some: { type: flag, resolvedAt: null } } } : {}),
    ...(from || to ? { placedAt: { ...(from ? { gte: from } : {}), ...(to ? { lt: to } : {}) } } : {}),
    ...(awaitingRestock ? AWAITING_RESTOCK : {}),
    ...(term ? { OR: [{ orderNumber: term.toUpperCase() }, { contactPhone: term }] } : {}),
  };
}

function asDetails(details: Prisma.JsonValue): Record<string, unknown> | null {
  return details && typeof details === 'object' && !Array.isArray(details) ? details : null;
}
