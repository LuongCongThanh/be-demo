import { Injectable } from '@nestjs/common';
import { ConflictError, InvalidInputError, NotFoundError } from '#src/common/errors/business-errors.js';
import type { Paginated } from '#src/common/pagination/paginate.js';
import { AuditLog } from '#src/infrastructure/audit/audit-log.port.js';
import { Clock } from '#src/infrastructure/clock/clock.port.js';
import { TransactionRunner } from '#src/infrastructure/database/transaction-runner.port.js';
import { PaymentService } from '#src/modules/payment/services/payment.service.js';
import { OrderDirectory } from '#src/modules/returns-refunds/services/contracts/order-directory.port.js';
import { RefundRepository } from '#src/modules/returns-refunds/services/contracts/refund.repository.js';
import {
  RefundStatus,
  type Refund,
  type RefundQuery,
  type RefundRecording,
  type RefundView,
} from '#src/modules/returns-refunds/models/refund.model.js';

/**
 * Quản lý shop xem các Hoàn tiền và ghi nhận đã hoàn bằng tay (US-605, US-608): ở trang của Cổng với đơn online, chuyển khoản
 * với đơn COD (ADR 0006, ADR 0018). Hệ thống không gọi API hoàn tiền nào.
 */
@Injectable()
export class RefundsService {
  constructor(
    private readonly refunds: RefundRepository,
    private readonly orders: OrderDirectory,
    private readonly payments: PaymentService,
    private readonly auditLog: AuditLog,
    private readonly transactionRunner: TransactionRunner,
    private readonly clock: Clock,
  ) {}

  async list(query: RefundQuery): Promise<Paginated<RefundView>> {
    const page = await this.refunds.findPage(query);
    return { ...page, data: await this.describe(page.data) };
  }

  /** `REQUESTED → REFUNDED` một lần (BR-REF-03, BR-REF-04). Ghi nhận lại trả 409, không đổi mã hay ngày đã ghi. */
  async record(id: string, recording: RefundRecording, actorUserId: string): Promise<RefundView> {
    if (recording.refundedAt > this.clock.now()) throw new InvalidInputError('refundedAt cannot be in the future');
    await this.transactionRunner.run(async () => {
      const refund = await this.refunds.findById(id);
      if (!refund) throw new NotFoundError('Refund not found');
      assertReferences(refund, recording);
      if (!(await this.refunds.markRefunded(id, { ...recording, recordedById: actorUserId }))) {
        throw new ConflictError('Refund is already recorded', { code: 'refund_already_recorded' });
      }
      await this.auditLog.record({
        actorUserId,
        action: 'refund.record',
        entityType: 'refund',
        entityId: id,
        before: { status: RefundStatus.REQUESTED },
        after: {
          status: RefundStatus.REFUNDED,
          amount: Number(refund.amount),
          reference: recording.gatewayRefundRef ?? recording.bankTransferRef ?? null,
          refundedAt: recording.refundedAt.toISOString(),
        },
      });
    });
    const recorded = await this.refunds.findById(id);
    if (!recorded) throw new NotFoundError('Refund not found');
    return (await this.describe([recorded]))[0]!;
  }

  private async describe(refunds: Refund[]): Promise<RefundView[]> {
    const [orderNumbers, payments] = await Promise.all([
      this.orders.orderNumbersOf([...new Set(refunds.map(({ orderId }) => orderId))]),
      this.payments.describePayments(refunds.flatMap(({ paymentId }) => (paymentId ? [paymentId] : []))),
    ]);
    return refunds.map((refund) => {
      const payment = refund.paymentId ? payments.get(refund.paymentId) : undefined;
      return {
        ...refund,
        orderNumber: orderNumbers.get(refund.orderId) ?? '',
        gateway: payment?.gateway ?? null,
        gatewayTxnRef: payment?.gatewayTxnRef ?? null,
      };
    });
  }
}

/** Mã phải đúng nguồn tiền: Cổng cho Thanh toán online, chuyển khoản và 4 số cuối cho đơn COD; mã của nguồn kia bị từ chối. */
function assertReferences(refund: Refund, { gatewayRefundRef, bankTransferRef, receivingAccountLast4 }: RefundRecording): void {
  const isOnline = refund.paymentId !== null;
  if (isOnline && (!gatewayRefundRef || bankTransferRef || receivingAccountLast4)) {
    throw new InvalidInputError('An online refund needs gatewayRefundRef only');
  }
  if (!isOnline && (!bankTransferRef || !receivingAccountLast4 || gatewayRefundRef)) {
    throw new InvalidInputError('A COD refund needs bankTransferRef and receivingAccountLast4 only');
  }
}
