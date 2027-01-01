import { Injectable } from '@nestjs/common';
import { ConflictError, InvalidInputError, NotFoundError } from '#src/common/errors/business-errors.js';
import { AuditLog } from '#src/infrastructure/audit/audit-log.port.js';
import { Clock } from '#src/infrastructure/clock/clock.port.js';
import { TransactionRunner } from '#src/infrastructure/database/transaction-runner.port.js';
import { InventoryService } from '#src/modules/inventory/services/inventory.service.js';
import { OrderDirectory } from '#src/modules/returns-refunds/services/contracts/order-directory.port.js';
import { ReturnRepository } from '#src/modules/returns-refunds/services/contracts/return.repository.js';
import { RefundRequestsService } from '#src/modules/returns-refunds/services/refund-requests.service.js';
import { RETURN_NOT_FOUND } from '#src/modules/returns-refunds/services/return-requests.service.js';
import type { OrderSnapshot } from '#src/modules/returns-refunds/models/order-snapshot.model.js';
import { acceptedQuantity, lineRefund } from '#src/modules/returns-refunds/models/return-policy.js';
import { ReturnStatus, type DecidedLine, type LineDecision, type ReturnRecord } from '#src/modules/returns-refunds/models/return.model.js';

/**
 * Quyết định Đổi trả theo từng dòng (BR-RET-07, BR-RET-08): trong một giao dịch khoá đơn, tính số hoàn lũy kế, nhập lại phần
 * được chọn và tạo yêu cầu Hoàn tiền khi số hoàn lớn hơn 0.
 */
@Injectable()
export class ReturnDecisionService {
  constructor(
    private readonly returns: ReturnRepository,
    private readonly orders: OrderDirectory,
    private readonly inventory: InventoryService,
    private readonly refundRequests: RefundRequestsService,
    private readonly auditLog: AuditLog,
    private readonly transactionRunner: TransactionRunner,
    private readonly clock: Clock,
  ) {}

  async decide(id: string, decisions: LineDecision[], actorUserId: string): Promise<void> {
    await this.transactionRunner.run(async () => {
      const found = await this.returns.findById(id);
      if (!found) throw new NotFoundError(RETURN_NOT_FOUND);
      // Khoá đơn trước: hai yêu cầu của cùng đơn không dùng chung mốc `k` đã chấp nhận (BR-RET-07).
      const order = await this.orders.lock(found.orderId);
      const current = await this.returns.lockById(id);
      if (!order || !current) throw new NotFoundError(RETURN_NOT_FOUND);
      if (current.status !== ReturnStatus.RECEIVED) {
        throw new ConflictError(`Return is ${current.status}; only a received return can be decided`, { code: 'invalid_transition' });
      }

      const lines = decideLines(current, decisions, order, await this.returns.findByOrder(order.id));
      const status = lines.some(({ quantityAccepted }) => quantityAccepted > 0) ? ReturnStatus.ACCEPTED : ReturnStatus.REJECTED;
      await this.returns.decide(id, { status, decidedById: actorUserId, decidedAt: this.clock.now(), lines });

      const restocked = lines.filter(({ restock }) => restock);
      if (restocked.length > 0) {
        await this.inventory.restockReturned(
          { orderId: order.id, returnId: id },
          restocked.map(({ variantId, quantityAccepted }) => ({ variantId, quantity: quantityAccepted })),
          actorUserId,
        );
      }
      const refundAmount = lines.reduce((sum, line) => sum + line.refundAmount, 0n);
      if (refundAmount > 0n) await this.refundRequests.requestForReturn(order.id, id, refundAmount);

      await this.auditLog.record({
        actorUserId,
        action: 'return.decide',
        entityType: 'return',
        entityId: id,
        before: { status: current.status },
        after: {
          status,
          refundAmount: Number(refundAmount),
          items: lines.map(({ id: returnItemId, quantityAccepted, restock }) => ({ returnItemId, quantityAccepted, restock })),
        },
      });
    });
  }
}

/** Mỗi dòng của yêu cầu có đúng một quyết định, số chấp nhận từ 0 tới số gửi trả. Dòng chấp nhận 0 thì không nhập kho. */
function decideLines(current: ReturnRecord, decisions: LineDecision[], order: OrderSnapshot, returns: ReturnRecord[]): DecidedLine[] {
  const byId = new Map(decisions.map((decision) => [decision.returnItemId, decision]));
  if (byId.size !== decisions.length || byId.size !== current.items.length) {
    throw new InvalidInputError('Send exactly one decision for every item of the return');
  }
  return current.items.map((item) => {
    const decision = byId.get(item.id);
    if (!decision) throw new InvalidInputError(`Missing a decision for return item ${item.id}`);
    const { quantityAccepted } = decision;
    if (quantityAccepted < 0 || quantityAccepted > item.quantityReturned) {
      throw new InvalidInputError(`Accept between 0 and ${item.quantityReturned} of return item ${item.id}`);
    }
    const line = order.items.find(({ id }) => id === item.orderItemId);
    // FK giữ dòng đơn; thiếu là lỗi dữ liệu, không phải lỗi nghiệp vụ.
    if (!line) throw new Error(`Order item ${item.orderItemId} is missing`);
    return {
      id: item.id,
      variantId: line.variantId,
      quantityAccepted,
      restock: decision.restock && quantityAccepted > 0,
      refundAmount: lineRefund(line, acceptedQuantity(line.id, returns), quantityAccepted),
    };
  });
}
