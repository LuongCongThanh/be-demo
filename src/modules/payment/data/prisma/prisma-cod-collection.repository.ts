import { Inject, Injectable } from '@nestjs/common';
import { TransactionHost } from '@nestjs-cls/transactional';
import type { PrismaTransactionHost } from '#src/infrastructure/database/cls-transaction-runner.js';
import { CodCollectionRepository } from '#src/modules/payment/services/contracts/cod-collection.repository.js';
import type { CodCollection, CodCollectionStatus } from '#src/modules/payment/models/cod-collection.model.js';

const COD_COLLECTION_SELECT = { id: true, orderId: true, amount: true, status: true, collectedAt: true } as const;

@Injectable()
export class PrismaCodCollectionRepository extends CodCollectionRepository {
  constructor(@Inject(TransactionHost) private readonly txHost: PrismaTransactionHost) {
    super();
  }

  async createPending(orderId: string, amount: bigint): Promise<CodCollection> {
    return this.txHost.tx.codCollection.create({ data: { orderId, amount }, select: COD_COLLECTION_SELECT });
  }

  async changeFromPending(orderId: string, to: Exclude<CodCollectionStatus, 'PENDING'>, collectedAt: Date | null): Promise<boolean> {
    const { count } = await this.txHost.tx.codCollection.updateMany({
      where: { orderId, status: 'PENDING' },
      data: { status: to, collectedAt },
    });
    return count === 1;
  }

  async lockByOrder(orderId: string): Promise<CodCollection | null> {
    if (!this.txHost.isTransactionActive()) {
      throw new Error('lockByOrder requires an active transaction: call it inside TransactionRunner.run()');
    }
    await this.txHost.tx.$queryRaw`SELECT id FROM cod_collections WHERE order_id = ${orderId}::uuid FOR UPDATE`;
    return this.txHost.tx.codCollection.findUnique({ where: { orderId }, select: COD_COLLECTION_SELECT });
  }

  async findStatus(orderId: string): Promise<CodCollectionStatus | null> {
    const row = await this.txHost.tx.codCollection.findUnique({ where: { orderId }, select: { status: true } });
    return row?.status ?? null;
  }
}
