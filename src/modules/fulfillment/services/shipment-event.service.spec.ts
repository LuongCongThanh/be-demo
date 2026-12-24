import { describe, expect, it } from 'vitest';
import { FakeClock } from '#src/infrastructure/clock/testing/fake-clock.js';
import { TransactionRunner } from '#src/infrastructure/database/transaction-runner.port.js';
import { ShipmentStatus } from '#src/modules/fulfillment/models/shipment.model.js';
import { ShipmentEventService } from '#src/modules/fulfillment/services/shipment-event.service.js';
import { InMemoryShipmentEventRepository } from '#src/modules/fulfillment/testing/in-memory-shipment-event.repository.js';
import { InMemoryShipmentRepository } from '#src/modules/fulfillment/testing/in-memory-shipment.repository.js';

class InlineTransactionRunner extends TransactionRunner {
  run<T>(work: () => Promise<T>): Promise<T> {
    return work();
  }
}

const RECEIVED = new Date('2026-12-24T03:00:00.000Z');
const MINUTE = 60_000;

function setup(status: ShipmentStatus = ShipmentStatus.CREATED) {
  const clock = new FakeClock(RECEIVED);
  const shipments = new InMemoryShipmentRepository();
  shipments.rows.set('order-1', {
    id: 'shipment-1',
    orderId: 'order-1',
    status,
    ghnOrderCode: 'GHN1',
    codAmount: 0n,
    carrierFee: null,
    lastError: null,
    handedOverById: 'staff-1',
  });
  const events = new InMemoryShipmentEventRepository(
    () => 'order-1',
    () => clock.now(),
  );
  const service = new ShipmentEventService(shipments, events, new InlineTransactionRunner(), clock);
  const report = (ghnStatus: string, at = RECEIVED) => ({ ghnStatus, occurredAt: at, payload: { Status: ghnStatus } });
  return { clock, shipments, events, service, report };
}

describe('ShipmentEventService.receiveWebhook', () => {
  it('BR-SHP-06: progress is stored applied and moves the shipment; delivered waits for the worker', async () => {
    const { service, events, shipments, report } = setup();

    await expect(service.receiveWebhook('GHN1', report('delivering'))).resolves.toBe('stored');
    await expect(service.receiveWebhook('GHN1', report('delivered', new Date(RECEIVED.getTime() + MINUTE)))).resolves.toBe('stored');

    expect(events.rows.map((row) => [row.ghnStatus, row.source, row.appliedAt === null, row.nextAttemptAt?.toISOString()])).toEqual([
      ['delivering', 'WEBHOOK', false, undefined],
      ['delivered', 'WEBHOOK', true, RECEIVED.toISOString()],
    ]);
    expect(shipments.rows.get('order-1')?.status).toBe(ShipmentStatus.DELIVERED);
  });

  it('BR-SHP-06: the same status at the same GHN time is a duplicate; an unknown order code is ignored', async () => {
    const { service, events, report } = setup();
    await service.receiveWebhook('GHN1', report('delivered'));

    await expect(service.receiveWebhook('GHN1', report('delivered'))).resolves.toBe('duplicate');
    await expect(service.receiveWebhook('NOPE', report('delivered'))).resolves.toBe('unknown_shipment');
    expect(events.rows).toHaveLength(1);
  });

  it('BR-SHP-08: GHN cancelling a shipment the system already cancelled needs no order change', async () => {
    const { service, events, report } = setup(ShipmentStatus.CANCELLED);

    await service.receiveWebhook('GHN1', report('cancel'));

    expect(events.rows[0]?.appliedAt).toEqual(RECEIVED);
  });

  it('BR-SHP-06: an unknown GHN status is stored applied and leaves the shipment status alone', async () => {
    const { service, events, shipments, report } = setup();

    await service.receiveWebhook('GHN1', report('teleported'));

    expect(events.rows[0]?.appliedAt).toEqual(RECEIVED);
    expect(shipments.rows.get('order-1')?.status).toBe(ShipmentStatus.CREATED);
  });
});

describe('ShipmentEventService — applying events', () => {
  it('BR-SHP-06: due events carry their order and outcome; settling one twice applies it once', async () => {
    const { service, report } = setup();
    await service.receiveWebhook('GHN1', report('returned'));

    const [due] = await service.findDue(10);

    expect(due).toEqual({
      id: 'event-1',
      orderId: 'order-1',
      ghnStatus: 'returned',
      outcome: 'returned',
      occurredAt: RECEIVED,
      attempts: 0,
      receivedAt: RECEIVED,
    });
    await expect(service.settle(due!.id)).resolves.toBe(true);
    await expect(service.settle(due!.id)).resolves.toBe(false);
    await expect(service.findDue(10)).resolves.toEqual([]);
  });

  it('BR-SHP-06: an early event is retried after 1, 2, 5, 10, 30 then 60 minutes and stops after 10 attempts', async () => {
    const { service, clock, report } = setup();
    await service.receiveWebhook('GHN1', report('delivered'));
    const delays: (number | null)[] = [];

    for (let attempt = 0; attempt < 10; attempt++) {
      const [due] = await service.findDue(10);
      const next = await service.retryLater(due!);
      delays.push(next ? (next.getTime() - clock.now().getTime()) / MINUTE : null);
      if (next) clock.set(next);
    }

    expect(delays).toEqual([1, 2, 5, 10, 30, 60, 60, 60, 60, null]);
    clock.advance(24 * 60 * MINUTE);
    await expect(service.findDue(10)).resolves.toEqual([]);
  });

  it('BR-SHP-06: retrying stops once the next attempt would fall more than 24 hours after the event arrived', async () => {
    const { service, clock, report } = setup();
    await service.receiveWebhook('GHN1', report('delivered'));
    clock.advance(24 * 60 * MINUTE - 30_000);

    const [due] = await service.findDue(10);

    await expect(service.retryLater(due!)).resolves.toBeNull();
  });
});
