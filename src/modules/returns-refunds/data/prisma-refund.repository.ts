import { Inject, Injectable } from '@nestjs/common';
import { TransactionHost } from '@nestjs-cls/transactional';
import type { Prisma } from '#src/generated/prisma/client.js';
import { NEWEST_FIRST, paginate, type Paginated } from '#src/common/pagination/paginate.js';
import type { PrismaTransactionHost } from '#src/infrastructure/database/cls-transaction-runner.js';
import { RefundRepository } from '#src/modules/returns-refunds/services/contracts/refund.repository.js';
import type {
  NewRefund,
  Refund,
  RefundQuery,
  RefundReason,
  RefundRecording,
  RefundSource,
} from '#src/modules/returns-refunds/models/refund.model.js';

const REFUND_SELECT = {
  id: true,
  orderId: true,
  paymentId: true,
  codCollectionId: true,
  returnId: true,
  reason: true,
  amount: true,
  status: true,
  gatewayRefundRef: true,
  bankTransferRef: true,
  receivingAccountLast4: true,
  refundedAt: true,
  createdAt: true,
} satisfies Prisma.RefundSelect;

function sourceColumn({ kind, id }: RefundSource): { paymentId: string } | { codCollectionId: string } {
  return kind === 'PAYMENT' ? { paymentId: id } : { codCollectionId: id };
}

@Injectable()
export class PrismaRefundRepository extends RefundRepository {
  constructor(@Inject(TransactionHost) private readonly txHost: PrismaTransactionHost) {
    super();
  }

  findOperation(source: RefundSource, reason: RefundReason, returnId: string | null): Promise<Refund | null> {
    return this.txHost.tx.refund.findFirst({ where: { ...sourceColumn(source), reason, returnId }, select: REFUND_SELECT });
  }

  async sumOf(source: RefundSource): Promise<bigint> {
    const { _sum } = await this.txHost.tx.refund.aggregate({ where: sourceColumn(source), _sum: { amount: true } });
    return _sum.amount ?? 0n;
  }

  create({ source, returnId, reason, amount }: NewRefund): Promise<Refund> {
    return this.txHost.tx.refund.create({
      data: { orderId: source.orderId, ...sourceColumn(source), returnId, reason, amount },
      select: REFUND_SELECT,
    });
  }

  findById(id: string): Promise<Refund | null> {
    return this.txHost.tx.refund.findUnique({ where: { id }, select: REFUND_SELECT });
  }

  async findByReturns(returnIds: string[]): Promise<Refund[]> {
    if (returnIds.length === 0) return [];
    return this.txHost.tx.refund.findMany({ where: { returnId: { in: returnIds } }, select: REFUND_SELECT });
  }

  findPage({ page, limit, status, reason }: RefundQuery): Promise<Paginated<Refund>> {
    const { refund } = this.txHost.tx;
    const where: Prisma.RefundWhereInput = { ...(status ? { status } : {}), ...(reason ? { reason } : {}) };
    return paginate(
      page,
      limit,
      (args) => refund.findMany({ where, orderBy: [...NEWEST_FIRST], select: REFUND_SELECT, ...args }),
      () => refund.count({ where }),
    );
  }

  async markRefunded(id: string, recording: RefundRecording & { recordedById: string }): Promise<boolean> {
    const { gatewayRefundRef, bankTransferRef, receivingAccountLast4, refundedAt, recordedById } = recording;
    const { count } = await this.txHost.tx.refund.updateMany({
      where: { id, status: 'REQUESTED' },
      data: { status: 'REFUNDED', gatewayRefundRef, bankTransferRef, receivingAccountLast4, refundedAt, recordedById },
    });
    return count === 1;
  }
}
