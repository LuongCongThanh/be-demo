import {
  ShipmentEventRepository,
  type DueShipmentEventRow,
  type NewShipmentEvent,
} from '#src/modules/fulfillment/services/contracts/shipment-event.repository.js';

type Row = NewShipmentEvent & { id: string; orderId: string; attempts: number; createdAt: Date };

/** Fake của Persistence Port: cùng UK `(shipment_id, dedup_key)` và cùng điều kiện như adapter Prisma. */
export class InMemoryShipmentEventRepository extends ShipmentEventRepository {
  readonly rows: Row[] = [];

  /** `orderOf` thay cho join `shipments` của adapter. */
  constructor(
    private readonly orderOf: (shipmentId: string) => string,
    private readonly now: () => Date,
  ) {
    super();
  }

  add(event: NewShipmentEvent): Promise<boolean> {
    if (this.rows.some((row) => row.shipmentId === event.shipmentId && row.dedupKey === event.dedupKey)) return Promise.resolve(false);
    this.rows.push({ ...event, id: `event-${this.rows.length + 1}`, orderId: this.orderOf(event.shipmentId), attempts: 0, createdAt: this.now() });
    return Promise.resolve(true);
  }

  findDue(now: Date, limit: number): Promise<DueShipmentEventRow[]> {
    const due = this.rows
      .filter((row) => row.appliedAt === null && row.nextAttemptAt !== null && row.nextAttemptAt <= now)
      .sort((a, b) => a.occurredAt.getTime() - b.occurredAt.getTime())
      .slice(0, limit);
    return Promise.resolve(
      due.map((row) => ({
        id: row.id,
        orderId: row.orderId,
        ghnStatus: row.ghnStatus,
        occurredAt: row.occurredAt,
        attempts: row.attempts,
        receivedAt: row.createdAt,
      })),
    );
  }

  markApplied(id: string, at: Date): Promise<boolean> {
    const row = this.rows.find((candidate) => candidate.id === id && candidate.appliedAt === null);
    if (!row) return Promise.resolve(false);
    Object.assign(row, { appliedAt: at, nextAttemptAt: null });
    return Promise.resolve(true);
  }

  reschedule(id: string, attempts: number, nextAttemptAt: Date | null): Promise<void> {
    const row = this.rows.find((candidate) => candidate.id === id && candidate.appliedAt === null);
    if (row) Object.assign(row, { attempts, nextAttemptAt });
    return Promise.resolve();
  }
}
