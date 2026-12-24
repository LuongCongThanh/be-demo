import { Inject, Injectable } from '@nestjs/common';
import { TransactionHost } from '@nestjs-cls/transactional';
import type { PrismaTransactionHost } from '#src/infrastructure/database/cls-transaction-runner.js';
import { MAX_POLL_ATTEMPTS, POLLED_STATUSES, type PolledShipment } from '#src/modules/fulfillment/models/shipment-polling.model.js';
import { ShipmentStatus, type Shipment } from '#src/modules/fulfillment/models/shipment.model.js';
import { ShipmentRepository, type ShipmentStart } from '#src/modules/fulfillment/services/contracts/shipment.repository.js';

const SHIPMENT_SELECT = { id: true, orderId: true, status: true, ghnOrderCode: true, codAmount: true, lastError: true } as const;
const PENDING = { in: [ShipmentStatus.CREATING, ShipmentStatus.CREATION_UNKNOWN] };

@Injectable()
export class PrismaShipmentRepository extends ShipmentRepository {
  constructor(@Inject(TransactionHost) private readonly txHost: PrismaTransactionHost) {
    super();
  }

  findByOrderId(orderId: string): Promise<Shipment | null> {
    return this.txHost.tx.shipment.findUnique({ where: { orderId }, select: SHIPMENT_SELECT });
  }

  findByGhnOrderCode(ghnOrderCode: string): Promise<Shipment | null> {
    return this.txHost.tx.shipment.findUnique({ where: { ghnOrderCode }, select: SHIPMENT_SELECT });
  }

  async recordGhnEvent(shipmentId: string, occurredAt: Date, status: ShipmentStatus | null): Promise<void> {
    await this.txHost.tx.shipment.updateMany({
      where: { id: shipmentId, OR: [{ lastEventAt: null }, { lastEventAt: { lt: occurredAt } }] },
      data: status ? { lastEventAt: occurredAt, status } : { lastEventAt: occurredAt },
    });
  }

  /**
   * `INSERT ... ON CONFLICT DO NOTHING` theo UK `order_id`, rồi `UPDATE` có điều kiện `CREATION_FAILED`: mỗi câu nguyên tử,
   * nên hai bàn giao đồng thời chỉ một bên được `true` (bên sau chờ khoá của dòng vừa chèn).
   */
  async startCreation({ orderId, codAmount, handedOverById }: ShipmentStart): Promise<boolean> {
    const { count: inserted } = await this.txHost.tx.shipment.createMany({
      data: [{ orderId, codAmount, handedOverById, status: ShipmentStatus.CREATING }],
      skipDuplicates: true,
    });
    if (inserted === 1) return true;
    const { count: reused } = await this.txHost.tx.shipment.updateMany({
      where: { orderId, status: ShipmentStatus.CREATION_FAILED },
      data: { status: ShipmentStatus.CREATING, codAmount, handedOverById, lastError: null },
    });
    return reused === 1;
  }

  async markCreated(orderId: string, { ghnOrderCode, carrierFee }: { ghnOrderCode: string; carrierFee: bigint | null }): Promise<boolean> {
    const { count } = await this.txHost.tx.shipment.updateMany({
      where: { orderId, status: PENDING },
      data: { status: ShipmentStatus.CREATED, ghnOrderCode, carrierFee, lastError: null },
    });
    return count === 1;
  }

  async markPendingAs(orderId: string, status: 'CREATION_FAILED' | 'CREATION_UNKNOWN', error: string): Promise<boolean> {
    const { count } = await this.txHost.tx.shipment.updateMany({ where: { orderId, status: PENDING }, data: { status, lastError: error } });
    return count === 1;
  }

  async recordCancellation(orderId: string, cancelled: boolean, error: string | null): Promise<void> {
    await this.txHost.tx.shipment.update({
      where: { orderId },
      data: cancelled ? { status: ShipmentStatus.CANCELLED, lastError: null } : { lastError: error },
    });
  }

  findDueForPolling(now: Date, limit: number): Promise<PolledShipment[]> {
    return this.txHost.tx.shipment.findMany({
      where: {
        status: { in: [...POLLED_STATUSES] },
        pollAttempts: { lt: MAX_POLL_ATTEMPTS },
        OR: [{ nextPollAt: null }, { nextPollAt: { lte: now } }],
      },
      orderBy: [{ updatedAt: 'asc' }, { id: 'asc' }],
      take: limit,
      select: { ...SHIPMENT_SELECT, pollAttempts: true, updatedAt: true },
    });
  }

  async recordPoll(shipmentId: string, pollAttempts: number, nextPollAt: Date | null): Promise<void> {
    await this.txHost.tx.shipment.update({ where: { id: shipmentId }, data: { pollAttempts, nextPollAt } });
  }
}
