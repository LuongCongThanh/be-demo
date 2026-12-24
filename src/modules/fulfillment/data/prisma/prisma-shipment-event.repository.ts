import { Inject, Injectable } from '@nestjs/common';
import { TransactionHost } from '@nestjs-cls/transactional';
import type { Prisma } from '#src/generated/prisma/client.js';
import type { PrismaTransactionHost } from '#src/infrastructure/database/cls-transaction-runner.js';
import {
  ShipmentEventRepository,
  type DueShipmentEventRow,
  type NewShipmentEvent,
} from '#src/modules/fulfillment/services/contracts/shipment-event.repository.js';

@Injectable()
export class PrismaShipmentEventRepository extends ShipmentEventRepository {
  constructor(@Inject(TransactionHost) private readonly txHost: PrismaTransactionHost) {
    super();
  }

  /** `INSERT ... ON CONFLICT DO NOTHING` theo UK `(shipment_id, dedup_key)`: callback lặp đồng thời không lỗi. */
  async add(event: NewShipmentEvent): Promise<boolean> {
    const { count } = await this.txHost.tx.shipmentEvent.createMany({
      data: [{ ...event, rawPayload: event.rawPayload as Prisma.InputJsonObject }],
      skipDuplicates: true,
    });
    return count === 1;
  }

  async findDue(now: Date, limit: number): Promise<DueShipmentEventRow[]> {
    const rows = await this.txHost.tx.shipmentEvent.findMany({
      where: { appliedAt: null, nextAttemptAt: { lte: now } },
      orderBy: [{ occurredAt: 'asc' }, { id: 'asc' }],
      take: limit,
      select: { id: true, ghnStatus: true, occurredAt: true, attempts: true, createdAt: true, shipment: { select: { orderId: true } } },
    });
    return rows.map((row) => ({
      id: row.id,
      orderId: row.shipment.orderId,
      ghnStatus: row.ghnStatus,
      occurredAt: row.occurredAt,
      attempts: row.attempts,
      receivedAt: row.createdAt,
    }));
  }

  async markApplied(id: string, at: Date): Promise<boolean> {
    const { count } = await this.txHost.tx.shipmentEvent.updateMany({ where: { id, appliedAt: null }, data: { appliedAt: at, nextAttemptAt: null } });
    return count === 1;
  }

  async reschedule(id: string, attempts: number, nextAttemptAt: Date | null): Promise<void> {
    await this.txHost.tx.shipmentEvent.updateMany({ where: { id, appliedAt: null }, data: { attempts, nextAttemptAt } });
  }
}
