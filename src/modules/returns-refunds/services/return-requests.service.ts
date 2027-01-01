import { Injectable } from '@nestjs/common';
import { ConflictError, InvalidInputError, NotFoundError } from '#src/common/errors/business-errors.js';
import { AuditLog } from '#src/infrastructure/audit/audit-log.port.js';
import { Clock } from '#src/infrastructure/clock/clock.port.js';
import { TransactionRunner } from '#src/infrastructure/database/transaction-runner.port.js';
import { OrderDirectory } from '#src/modules/returns-refunds/services/contracts/order-directory.port.js';
import { RefundRepository } from '#src/modules/returns-refunds/services/contracts/refund.repository.js';
import { ReturnRepository } from '#src/modules/returns-refunds/services/contracts/return.repository.js';
import type { OrderSnapshot } from '#src/modules/returns-refunds/models/order-snapshot.model.js';
import type { Refund } from '#src/modules/returns-refunds/models/refund.model.js';
import {
  isReasonAllowed,
  isWithinReturnWindow,
  returnableQuantity,
  returnShippingPaidBy,
  type ReturnShippingPayer,
} from '#src/modules/returns-refunds/models/return-policy.js';
import { ReturnStatus, type ReturnChannel, type ReturnReason, type ReturnRecord } from '#src/modules/returns-refunds/models/return.model.js';

export const RETURN_NOT_FOUND = 'Return not found';
const ORDER_NOT_FOUND = 'Order not found';

export interface ReturnInput {
  reason: ReturnReason;
  channel: ReturnChannel;
  items: { orderItemId: string; quantity: number }[];
}

/** Đổi trả kèm Hoàn tiền của nó; `null` khi chưa quyết định, bị từ chối hoặc số hoàn bằng 0. */
export interface ReturnView extends ReturnRecord {
  refund: Refund | null;
  /** Suy ra từ lý do (BR-RET-06). */
  returnShippingPaidBy: ReturnShippingPayer;
}

/**
 * Quản lý shop ghi nhận Đổi trả, sửa lý do, ghi chú và xác nhận hàng về Kho (US-606, BR-RET-01..06, 10). Không đổi trạng
 * thái đơn. Quyết định Chấp nhận/Từ chối ở `ReturnDecisionService`.
 */
@Injectable()
export class ReturnRequestsService {
  constructor(
    private readonly returns: ReturnRepository,
    private readonly refunds: RefundRepository,
    private readonly orders: OrderDirectory,
    private readonly auditLog: AuditLog,
    private readonly transactionRunner: TransactionRunner,
    private readonly clock: Clock,
  ) {}

  async listOfOrder(orderId: string): Promise<ReturnView[]> {
    if (!(await this.orders.find(orderId))) throw new NotFoundError(ORDER_NOT_FOUND);
    const records = await this.returns.findByOrder(orderId);
    const refunds = new Map((await this.refunds.findByReturns(records.map(({ id }) => id))).map((refund) => [refund.returnId, refund]));
    return records.map((record) => toView(record, refunds.get(record.id)));
  }

  async get(id: string): Promise<ReturnView> {
    const record = await this.returns.findById(id);
    if (!record) throw new NotFoundError(RETURN_NOT_FOUND);
    return toView(record, (await this.refunds.findByReturns([id]))[0]);
  }

  /** Khoá đơn như job Hoàn tất (T13): hoặc đơn còn `DELIVERED` và T13 thấy Đổi trả này, hoặc yêu cầu bị từ chối. */
  async record(orderId: string, { reason, channel, items }: ReturnInput, actorUserId: string): Promise<ReturnView> {
    // Hạn tính tới lúc server nhận yêu cầu, trước khi chờ khoá (BR-RET-01.3).
    const requestedAt = this.clock.now();
    const created = await this.transactionRunner.run(async () => {
      const order = await this.orders.lock(orderId);
      if (!order) throw new NotFoundError(ORDER_NOT_FOUND);
      if (order.status !== 'DELIVERED' || !order.deliveredAt || !isWithinReturnWindow(order.deliveredAt, requestedAt)) {
        throw new ConflictError('Only a delivered order can be returned, within 7 days of delivery', { code: 'return_not_allowed' });
      }
      assertItemsReturnable(order, items, await this.returns.findByOrder(orderId));
      assertReasonAllowed(
        reason,
        order,
        items.map(({ orderItemId }) => orderItemId),
      );
      const record = await this.returns.create({
        orderId,
        requestedAt,
        channel,
        reason,
        createdById: actorUserId,
        items: items.map(({ orderItemId, quantity }) => ({ orderItemId, quantityReturned: quantity })),
      });
      await this.audit(record.id, 'return.create', actorUserId, undefined, { orderId, status: record.status, reason, channel, items });
      return record;
    });
    return toView(created, undefined);
  }

  /** Sửa được tới khi xét Chấp nhận/Từ chối (BR-RET-10.2). Gửi lại đúng lý do cũ thì không ghi gì. */
  async changeReason(id: string, reason: ReturnReason, actorUserId: string): Promise<ReturnView> {
    await this.transactionRunner.run(async () => {
      const current = await this.lock(id);
      if (current.status !== ReturnStatus.RECORDED && current.status !== ReturnStatus.RECEIVED) {
        throw new ConflictError(`Reason cannot change once the return is ${current.status}`, { code: 'invalid_transition' });
      }
      if (current.reason === reason) return;
      const order = await this.orders.find(current.orderId);
      if (!order) throw new NotFoundError(ORDER_NOT_FOUND);
      assertReasonAllowed(
        reason,
        order,
        current.items.map(({ orderItemId }) => orderItemId),
      );
      await this.returns.updateReason(id, reason);
      await this.audit(id, 'return.reason-update', actorUserId, { reason: current.reason }, { reason });
    });
    return this.get(id);
  }

  /** Hàng gửi trả đã về Kho. Chưa cộng Tồn kho: việc đó chờ quyết định theo dòng (business/05 §4.4). */
  async receive(id: string, actorUserId: string): Promise<ReturnView> {
    await this.transactionRunner.run(async () => {
      const current = await this.lock(id);
      if (!(await this.returns.markReceived(id, { receivedById: actorUserId, receivedAt: this.clock.now() }))) {
        throw new ConflictError(`Return is ${current.status}; only a recorded return can be received`, { code: 'invalid_transition' });
      }
      await this.audit(id, 'return.receive', actorUserId, { status: current.status }, { status: ReturnStatus.RECEIVED });
    });
    return this.get(id);
  }

  /** Ghi chú gửi lại hàng (BR-RET-09) hoặc phí ship cửa hàng hoàn ngoài hệ thống (BR-RET-06), ở mọi trạng thái. */
  async updateNotes(id: string, notes: string, actorUserId: string): Promise<ReturnView> {
    await this.transactionRunner.run(async () => {
      const current = await this.lock(id);
      if (current.notes === notes) return;
      await this.returns.updateNotes(id, notes);
      await this.audit(id, 'return.notes-update', actorUserId, { notes: current.notes }, { notes });
    });
    return this.get(id);
  }

  private async lock(id: string): Promise<ReturnRecord> {
    const record = await this.returns.lockById(id);
    if (!record) throw new NotFoundError(RETURN_NOT_FOUND);
    return record;
  }

  private audit(
    entityId: string,
    action: string,
    actorUserId: string,
    before: Parameters<AuditLog['record']>[0]['before'],
    after: Parameters<AuditLog['record']>[0]['after'],
  ): Promise<void> {
    return this.auditLog.record({ actorUserId, action, entityType: 'return', entityId, before, after });
  }
}

function toView(record: ReturnRecord, refund: Refund | undefined): ReturnView {
  return { ...record, refund: refund ?? null, returnShippingPaidBy: returnShippingPaidBy(record.reason) };
}

function assertItemsReturnable(order: OrderSnapshot, items: ReturnInput['items'], existing: ReturnRecord[]): void {
  const lines = new Map(order.items.map((line) => [line.id, line]));
  for (const { orderItemId, quantity } of items) {
    const line = lines.get(orderItemId);
    if (!line) throw new InvalidInputError(`Order has no item ${orderItemId}`);
    const left = returnableQuantity(line, existing);
    if (quantity > left) {
      throw new ConflictError(`Only ${left} of item ${orderItemId} can still be returned`, { code: 'return_quantity_exceeded' });
    }
  }
}

function assertReasonAllowed(reason: ReturnReason, order: OrderSnapshot, orderItemIds: string[]): void {
  const blocked = order.items.find((line) => orderItemIds.includes(line.id) && !isReasonAllowed(reason, line));
  if (!blocked) return;
  throw new ConflictError(`Item ${blocked.id} was sold at more than 50% off and cannot be returned for a change of mind`, {
    code: 'return_reason_not_allowed',
  });
}
