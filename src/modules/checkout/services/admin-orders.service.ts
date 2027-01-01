import { Injectable } from '@nestjs/common';
import { NotFoundError } from '#src/common/errors/business-errors.js';
import type { Paginated } from '#src/common/pagination/paginate.js';
import { DataAccessLog } from '#src/infrastructure/data-access-log/data-access-log.port.js';
import { UserProfileService } from '#src/modules/user-profile/services/user-profile.service.js';
import { AdminOrderRepository } from '#src/modules/checkout/services/contracts/admin-order.repository.js';
import type { AdminOrderDetail, AdminOrderQuery, AdminOrderSummary } from '#src/modules/checkout/models/admin-order.model.js';
import { PaymentMethod } from '#src/modules/checkout/models/checkout.model.js';
import { phoneQueryOf } from '#src/modules/checkout/models/admin-order-search.js';
import { OrderFlagType } from '#src/modules/checkout/models/order-flag.model.js';
import { isAwaitingRestock } from '#src/modules/checkout/models/order-snapshot.model.js';
import { staffActionsFor } from '#src/modules/checkout/models/order-transitions.js';

export const ORDER_NOT_FOUND = 'Order not found';

/**
 * Quản lý shop xem danh sách và chi tiết đơn (US-601 AC1, US-602 AC3). Họ tên người thực hiện trong lịch sử lấy qua
 * `UserProfileService` (`user-profile` sở hữu cột họ tên, ADR 0023). `view` và `list` theo SĐT ghi lịch sử truy cập
 * (CMP-07, Ticket 116) trước khi trả; `get` không ghi, vì chuyển trạng thái cũng trả chi tiết qua nó (Q9).
 */
@Injectable()
export class AdminOrdersService {
  constructor(
    private readonly orders: AdminOrderRepository,
    private readonly profiles: UserProfileService,
    private readonly accessLog: DataAccessLog,
  ) {}

  /** Tìm theo SĐT (Q4) thì ghi `SEARCH_BY_PHONE`; danh sách, Mã đơn hay `customerId` thì không (CMP-07). */
  async list(query: AdminOrderQuery, { actorUserId }: { actorUserId: string }): Promise<Paginated<AdminOrderSummary>> {
    const page = await this.orders.findPage(query);
    const phone = phoneQueryOf(query.q);
    if (phone) await this.accessLog.record({ action: 'SEARCH_BY_PHONE', staffUserId: actorUserId, phone });
    return page;
  }

  /** Lượt mở chi tiết đơn: ghi `VIEW_ORDER` trỏ tới đơn và Tài khoản đã đặt (AC04). */
  async view(orderId: string, { canManage, actorUserId }: { canManage: boolean; actorUserId: string }): Promise<AdminOrderDetail> {
    const detail = await this.get(orderId, { canManage });
    await this.accessLog.record({ action: 'VIEW_ORDER', staffUserId: actorUserId, orderId: detail.id, subjectUserId: detail.customerId });
    return detail;
  }

  /** `canManage`: người gọi có `OPERATIONS_ORDER_MANAGE`; không có thì `allowedActions` rỗng. */
  async get(orderId: string, { canManage }: { canManage: boolean }): Promise<AdminOrderDetail> {
    const order = await this.orders.findById(orderId);
    if (!order) throw new NotFoundError(ORDER_NOT_FOUND);
    const actorIds = order.statusHistory.flatMap(({ actorUserId }) => (actorUserId ? [actorUserId] : []));
    const names = actorIds.length > 0 ? await this.profiles.fullNamesOf(actorIds) : new Map<string, string | null>();
    const hasShipmentException = order.openFlags.some(({ type }) => type === OrderFlagType.SHIPMENT_EXCEPTION);
    const isCod = order.paymentMethod === PaymentMethod.COD;
    return {
      ...order,
      statusHistory: order.statusHistory.map((change) => ({
        ...change,
        actorName: change.actorUserId ? (names.get(change.actorUserId) ?? null) : null,
      })),
      allowedActions: canManage ? staffActionsFor(order.status, order.paymentMethod, hasShipmentException) : [],
      awaitingRestock: isAwaitingRestock(order),
      previousReturnedToSenderCount: isCod ? await this.orders.countOtherReturnedToSender(order.contactPhone, order.id) : null,
    };
  }
}
