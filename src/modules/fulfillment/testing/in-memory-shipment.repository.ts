import { ShipmentStatus, isCreationPending, type Shipment } from '#src/modules/fulfillment/models/shipment.model.js';
import { ShipmentRepository, type ShipmentStart } from '#src/modules/fulfillment/services/contracts/shipment.repository.js';

/** Fake của Persistence Port: cùng điều kiện chuyển trạng thái như adapter Prisma. */
export class InMemoryShipmentRepository extends ShipmentRepository {
  readonly rows = new Map<string, Shipment & { carrierFee: bigint | null; handedOverById: string }>();

  findByOrderId(orderId: string): Promise<Shipment | null> {
    const row = this.rows.get(orderId);
    return Promise.resolve(row ? toShipment(row) : null);
  }

  startCreation({ orderId, codAmount, handedOverById }: ShipmentStart): Promise<boolean> {
    const row = this.rows.get(orderId);
    if (row && row.status !== ShipmentStatus.CREATION_FAILED) return Promise.resolve(false);
    this.rows.set(orderId, {
      id: row?.id ?? `shipment-${this.rows.size + 1}`,
      orderId,
      status: ShipmentStatus.CREATING,
      ghnOrderCode: null,
      codAmount,
      carrierFee: null,
      lastError: null,
      handedOverById,
    });
    return Promise.resolve(true);
  }

  markCreated(orderId: string, { ghnOrderCode, carrierFee }: { ghnOrderCode: string; carrierFee: bigint | null }): Promise<boolean> {
    return this.updatePending(orderId, { status: ShipmentStatus.CREATED, ghnOrderCode, carrierFee, lastError: null });
  }

  markPendingAs(orderId: string, status: 'CREATION_FAILED' | 'CREATION_UNKNOWN', error: string): Promise<boolean> {
    return this.updatePending(orderId, { status, lastError: error });
  }

  recordCancellation(orderId: string, cancelled: boolean, error: string | null): Promise<void> {
    const row = this.rows.get(orderId);
    if (row) this.rows.set(orderId, { ...row, status: cancelled ? ShipmentStatus.CANCELLED : row.status, lastError: error });
    return Promise.resolve();
  }

  private updatePending(orderId: string, change: Partial<Shipment & { carrierFee: bigint | null }>): Promise<boolean> {
    const row = this.rows.get(orderId);
    if (!row || !isCreationPending(row.status)) return Promise.resolve(false);
    this.rows.set(orderId, { ...row, ...change });
    return Promise.resolve(true);
  }
}

function toShipment({ id, orderId, status, ghnOrderCode, codAmount, lastError }: Shipment): Shipment {
  return { id, orderId, status, ghnOrderCode, codAmount, lastError };
}
