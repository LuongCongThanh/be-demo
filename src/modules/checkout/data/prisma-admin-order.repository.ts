import { Inject, Injectable } from '@nestjs/common';
import { TransactionHost } from '@nestjs-cls/transactional';
import type { Prisma } from '#src/generated/prisma/client.js';
import { NEWEST_FIRST, paginate, type Paginated } from '#src/common/pagination/paginate.js';
import type { PrismaTransactionHost } from '#src/infrastructure/database/cls-transaction-runner.js';
import { AdminOrderRepository } from '#src/modules/checkout/services/contracts/admin-order.repository.js';
import { ORDER_DETAIL_SELECT, toOrderDetail } from '#src/modules/checkout/data/prisma-buyer-order.repository.js';
import type { AdminOrderQuery, AdminOrderRecord, AdminOrderSummary, OrderShipmentSource } from '#src/modules/checkout/models/admin-order.model.js';
import type { LockedOrder, NewOrderStatusChange } from '#src/modules/checkout/models/buyer-order.model.js';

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
    const { id, userId, statusHistory, ...detail } = row;
    return { ...toOrderDetail(detail), id, customerId: userId, statusHistory };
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

  countOtherReturnedToSender(contactPhone: string, orderId: string): Promise<number> {
    return this.txHost.tx.order.count({ where: { contactPhone, status: 'RETURNED_TO_SENDER', id: { not: orderId } } });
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

  async updateStatusIf(
    orderId: string,
    from: LockedOrder['status'],
    to: LockedOrder['status'],
    changes: { deliveredAt?: Date } = {},
  ): Promise<boolean> {
    const { count } = await this.txHost.tx.order.updateMany({ where: { id: orderId, status: from }, data: { status: to, ...changes } });
    return count === 1;
  }

  async addStatusChange(change: NewOrderStatusChange): Promise<void> {
    await this.txHost.tx.orderStatusHistory.create({ data: change });
  }
}

/** `q` khớp đúng Mã đơn (in hoa, BR-ORD-03) hoặc SĐT liên hệ (lưu sau trim), để dùng unique index và index `contact_phone`. */
function toWhere({ status, paymentMethod, from, to, q, customerId }: AdminOrderQuery): Prisma.OrderWhereInput {
  const term = q?.trim();
  return {
    ...(status ? { status } : {}),
    ...(paymentMethod ? { paymentMethod } : {}),
    ...(customerId ? { userId: customerId } : {}),
    ...(from || to ? { placedAt: { ...(from ? { gte: from } : {}), ...(to ? { lt: to } : {}) } } : {}),
    ...(term ? { OR: [{ orderNumber: term.toUpperCase() }, { contactPhone: term }] } : {}),
  };
}
