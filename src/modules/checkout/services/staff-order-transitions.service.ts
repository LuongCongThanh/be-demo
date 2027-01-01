import { Injectable } from '@nestjs/common';
import { ConflictError, InvalidInputError, NotFoundError } from '#src/common/errors/business-errors.js';
import { AuditLog } from '#src/infrastructure/audit/audit-log.port.js';
import { TransactionRunner } from '#src/infrastructure/database/transaction-runner.port.js';
import { InventoryService } from '#src/modules/inventory/services/inventory.service.js';
import { VoucherService } from '#src/modules/voucher/services/voucher.service.js';
import { PaymentService } from '#src/modules/payment/services/payment.service.js';
import { FulfillmentService } from '#src/modules/fulfillment/services/fulfillment.service.js';
import { AdminOrdersService, ORDER_NOT_FOUND } from '#src/modules/checkout/services/admin-orders.service.js';
import { ShipmentIncidentService } from '#src/modules/checkout/services/shipment-incident.service.js';
import { AdminOrderRepository } from '#src/modules/checkout/services/contracts/admin-order.repository.js';
import type { AdminOrderDetail } from '#src/modules/checkout/models/admin-order.model.js';
import { OrderStatus, PaymentMethod, type GoodsAtCancel } from '#src/modules/checkout/models/checkout.model.js';
import {
  SHIPMENT_INCIDENT_CANCEL,
  STAFF_ACTION_TARGETS,
  findTransition,
  type StaffOrderAction,
} from '#src/modules/checkout/models/order-transitions.js';

const AUDIT_ACTIONS: Readonly<Record<StaffOrderAction, string>> = {
  CONFIRM: 'order.confirm',
  START_PACKING: 'order.start-packing',
  CANCEL: 'order.cancel',
};

export interface StaffActor {
  actorUserId: string;
  /** Bắt buộc với huỷ (T7 bởi Staff, T9, T14); DTO kiểm. */
  reason?: string;
  /** Hàng ở đâu: bắt buộc với T14, không nhận ở huỷ khác. */
  goods?: GoodsAtCancel;
}

/** Lỗi riêng của một đơn trong request hàng loạt: đơn không có (404) hoặc không chuyển được (409). */
export type StaffBulkError = NotFoundError | ConflictError;

/** Kết quả từng đơn của một request hàng loạt: lỗi riêng của một đơn không làm fail cả lô. */
export type StaffBulkResult = { orderId: string; ok: true; status: OrderStatus } | { orderId: string; ok: false; error: StaffBulkError };

/**
 * Quản lý shop xác nhận (T6), đưa vào Đang đóng gói (T8) và huỷ (T7, T9, T14) đơn COD (US-602, US-604, US-609). Mỗi đơn một giao
 * dịch: khoá đơn → bảng chuyển → đổi trạng thái có điều kiện → khi huỷ: trả Hàng chờ xuất kèm movement, lượt Voucher, huỷ
 * Khoản thu COD (T14: xem `ShipmentIncidentService`) → lịch sử trạng thái và audit. Thao tác lặp hoặc đồng thời: request sau chờ khoá, thấy trạng thái mới và nhận 409,
 * nên không chuyển hai lần và không trả tồn, lượt Voucher hay huỷ Khoản thu COD hai lần.
 */
@Injectable()
export class StaffOrderTransitionsService {
  constructor(
    private readonly orders: AdminOrderRepository,
    private readonly inventory: InventoryService,
    private readonly vouchers: VoucherService,
    private readonly payments: PaymentService,
    private readonly auditLog: AuditLog,
    private readonly transactionRunner: TransactionRunner,
    private readonly reads: AdminOrdersService,
    private readonly fulfillment: FulfillmentService,
    private readonly incidents: ShipmentIncidentService,
  ) {}

  async change(orderId: string, action: StaffOrderAction, actor: StaffActor): Promise<AdminOrderDetail> {
    await this.apply(orderId, action, actor);
    return this.reads.get(orderId, { canManage: true });
  }

  /** Đơn theo thứ tự gửi; mỗi đơn một giao dịch riêng. Lỗi khác 404/409 vẫn làm fail request (đơn trước đó đã chuyển). */
  async changeMany(orderIds: string[], action: StaffOrderAction, actor: StaffActor): Promise<StaffBulkResult[]> {
    const results: StaffBulkResult[] = [];
    for (const orderId of orderIds) {
      try {
        results.push({ orderId, ok: true, status: await this.apply(orderId, action, actor) });
      } catch (error) {
        if (!(error instanceof NotFoundError || error instanceof ConflictError)) throw error;
        results.push({ orderId, ok: false, error });
      }
    }
    return results;
  }

  private apply(orderId: string, action: StaffOrderAction, { actorUserId, reason, goods }: StaffActor): Promise<OrderStatus> {
    const to = STAFF_ACTION_TARGETS[action];
    return this.transactionRunner.run(async () => {
      const order = await this.orders.lockById(orderId);
      if (!order) throw new NotFoundError(ORDER_NOT_FOUND);
      const transition = findTransition({ from: order.status, to, actor: 'STAFF', paymentMethod: order.paymentMethod });
      // business/05 §4.5: GHN đang tạo hoặc chưa rõ đã tạo Vận đơn chưa thì chưa huỷ được. Bàn giao cũng khoá đơn này.
      if (transition && to === OrderStatus.CANCELLED && (await this.fulfillment.hasPendingCreation(order.id))) {
        throw new ConflictError('Order has a shipment being created at GHN', { code: 'shipment_creation_pending' });
      }
      const incident = transition?.id === SHIPMENT_INCIDENT_CANCEL;
      const goodsAtCancel = incident ? await this.incidents.assertCancellable(order.id, goods) : undefined;
      if (transition && !incident && goods) throw new InvalidInputError('goods applies only to cancelling a shipping order');
      if (!transition || !(await this.orders.updateStatusIf(order.id, transition.from, transition.to, goodsAtCancel && { goodsAtCancel }))) {
        throw new ConflictError(`Order cannot move from ${order.status} to ${to}`, { code: 'invalid_transition' });
      }
      if (to === OrderStatus.CANCELLED) {
        if (incident) {
          await this.incidents.settle(order.id, actorUserId);
        } else {
          await this.inventory.returnAwaitingDispatch(order.id, actorUserId);
          await this.vouchers.releaseUsage(order.id);
        }
        if (order.paymentMethod === PaymentMethod.COD) await this.payments.cancelCodReceivable(order.id);
      }
      await this.orders.addStatusChange({
        orderId: order.id,
        fromStatus: transition.from,
        toStatus: transition.to,
        transition: transition.id,
        actorType: 'STAFF',
        actorUserId,
        reason: reason ?? null,
      });
      await this.auditLog.record({
        actorUserId,
        action: AUDIT_ACTIONS[action],
        entityType: 'order',
        entityId: order.id,
        before: { status: transition.from },
        after: { status: transition.to, ...(goodsAtCancel ? { goodsAtCancel } : {}) },
        ...(reason ? { reason } : {}),
      });
      return transition.to;
    });
  }
}
