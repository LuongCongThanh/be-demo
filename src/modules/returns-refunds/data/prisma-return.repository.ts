import { Inject, Injectable } from '@nestjs/common';
import { TransactionHost } from '@nestjs-cls/transactional';
import type { Prisma } from '#src/generated/prisma/client.js';
import { NEWEST_FIRST } from '#src/common/pagination/paginate.js';
import type { PrismaTransactionHost } from '#src/infrastructure/database/cls-transaction-runner.js';
import { ReturnRepository } from '#src/modules/returns-refunds/services/contracts/return.repository.js';
import type { NewReturn, ReturnDecision, ReturnReason, ReturnRecord } from '#src/modules/returns-refunds/models/return.model.js';

const RETURN_SELECT = {
  id: true,
  orderId: true,
  status: true,
  requestedAt: true,
  channel: true,
  reason: true,
  notes: true,
  receivedAt: true,
  decidedAt: true,
  items: {
    orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
    select: { id: true, orderItemId: true, quantityReturned: true, quantityAccepted: true, restock: true, refundAmount: true },
  },
} satisfies Prisma.ReturnSelect;

@Injectable()
export class PrismaReturnRepository extends ReturnRepository {
  constructor(@Inject(TransactionHost) private readonly txHost: PrismaTransactionHost) {
    super();
  }

  create({ items, ...data }: NewReturn): Promise<ReturnRecord> {
    return this.txHost.tx.return.create({ data: { ...data, items: { create: items } }, select: RETURN_SELECT });
  }

  findById(id: string): Promise<ReturnRecord | null> {
    return this.txHost.tx.return.findUnique({ where: { id }, select: RETURN_SELECT });
  }

  async lockById(id: string): Promise<ReturnRecord | null> {
    if (!this.txHost.isTransactionActive()) {
      throw new Error('lockById requires an active transaction: call it inside TransactionRunner.run()');
    }
    await this.txHost.tx.$queryRaw`SELECT id FROM returns WHERE id = ${id}::uuid FOR UPDATE`;
    return this.findById(id);
  }

  findByOrder(orderId: string): Promise<ReturnRecord[]> {
    return this.txHost.tx.return.findMany({ where: { orderId }, orderBy: [...NEWEST_FIRST], select: RETURN_SELECT });
  }

  async updateReason(id: string, reason: ReturnReason): Promise<void> {
    await this.txHost.tx.return.update({ where: { id }, data: { reason } });
  }

  async updateNotes(id: string, notes: string): Promise<void> {
    await this.txHost.tx.return.update({ where: { id }, data: { notes } });
  }

  async markReceived(id: string, receipt: { receivedById: string; receivedAt: Date }): Promise<boolean> {
    const { count } = await this.txHost.tx.return.updateMany({ where: { id, status: 'RECORDED' }, data: { status: 'RECEIVED', ...receipt } });
    return count === 1;
  }

  async decide(id: string, { status, decidedById, decidedAt, lines }: ReturnDecision): Promise<boolean> {
    const { tx } = this.txHost;
    const { count } = await tx.return.updateMany({ where: { id, status: 'RECEIVED' }, data: { status, decidedById, decidedAt } });
    if (count !== 1) return false;
    for (const { id: lineId, quantityAccepted, restock, refundAmount } of lines) {
      await tx.returnItem.update({ where: { id: lineId, returnId: id }, data: { quantityAccepted, restock, refundAmount } });
    }
    return true;
  }

  async hasOpen(orderId: string): Promise<boolean> {
    const open = await this.txHost.tx.return.findFirst({
      where: {
        orderId,
        OR: [{ status: { in: ['RECORDED', 'RECEIVED'] } }, { status: 'ACCEPTED', refunds: { some: { status: 'REQUESTED' } } }],
      },
      select: { id: true },
    });
    return open !== null;
  }
}
