import { Injectable } from '@nestjs/common';
import { NotFoundError } from '#src/common/errors/business-errors.js';
import type { Paginated } from '#src/common/pagination/paginate.js';
import { UserProfileService } from '#src/modules/user-profile/services/user-profile.service.js';
import { AdminOrderRepository } from '#src/modules/checkout/services/contracts/admin-order.repository.js';
import type { AdminOrderDetail, AdminOrderQuery, AdminOrderSummary } from '#src/modules/checkout/models/admin-order.model.js';
import { PaymentMethod } from '#src/modules/checkout/models/checkout.model.js';
import { staffActionsFor } from '#src/modules/checkout/models/order-transitions.js';

export const ORDER_NOT_FOUND = 'Order not found';

/**
 * Quản lý shop xem danh sách và chi tiết đơn (US-601 AC1, US-602 AC3). Họ tên người thực hiện trong lịch sử lấy qua
 * `UserProfileService` (`user-profile` sở hữu cột họ tên, ADR 0023).
 */
@Injectable()
export class AdminOrdersService {
  constructor(
    private readonly orders: AdminOrderRepository,
    private readonly profiles: UserProfileService,
  ) {}

  list(query: AdminOrderQuery): Promise<Paginated<AdminOrderSummary>> {
    return this.orders.findPage(query);
  }

  /** `canManage`: người gọi có `OPERATIONS_ORDER_MANAGE`; không có thì `allowedActions` rỗng. */
  async get(orderId: string, { canManage }: { canManage: boolean }): Promise<AdminOrderDetail> {
    const order = await this.orders.findById(orderId);
    if (!order) throw new NotFoundError(ORDER_NOT_FOUND);
    const actorIds = order.statusHistory.flatMap(({ actorUserId }) => (actorUserId ? [actorUserId] : []));
    const names = actorIds.length > 0 ? await this.profiles.fullNamesOf(actorIds) : new Map<string, string | null>();
    const isCod = order.paymentMethod === PaymentMethod.COD;
    return {
      ...order,
      statusHistory: order.statusHistory.map((change) => ({
        ...change,
        actorName: change.actorUserId ? (names.get(change.actorUserId) ?? null) : null,
      })),
      allowedActions: canManage ? staffActionsFor(order.status, order.paymentMethod) : [],
      previousReturnedToSenderCount: isCod ? await this.orders.countOtherReturnedToSender(order.contactPhone, order.id) : null,
    };
  }
}
