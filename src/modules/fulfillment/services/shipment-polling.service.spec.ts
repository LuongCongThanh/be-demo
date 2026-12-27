import { Logger } from '@nestjs/common';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { FakeClock } from '#src/infrastructure/clock/testing/fake-clock.js';
import { TransactionRunner } from '#src/infrastructure/database/transaction-runner.port.js';
import { ShipmentStatus } from '#src/modules/fulfillment/models/shipment.model.js';
import { ShipmentCreationService } from '#src/modules/fulfillment/services/shipment-creation.service.js';
import { ShipmentEventService } from '#src/modules/fulfillment/services/shipment-event.service.js';
import { ShipmentPollingService } from '#src/modules/fulfillment/services/shipment-polling.service.js';
import { FakeGhnClient } from '#src/modules/fulfillment/testing/fake-ghn-client.js';
import { InMemoryAdministrativeUnitRepository } from '#src/modules/fulfillment/testing/in-memory-administrative-unit.repository.js';
import { InMemoryShipmentEventRepository } from '#src/modules/fulfillment/testing/in-memory-shipment-event.repository.js';
import { InMemoryGhnWardMappingRepository } from '#src/modules/fulfillment/testing/in-memory-ghn-ward-mapping.repository.js';
import { InMemoryShipmentRepository } from '#src/modules/fulfillment/testing/in-memory-shipment.repository.js';
import { RecordingOutbox } from '#src/modules/fulfillment/testing/recording-outbox.js';

class InlineTransactionRunner extends TransactionRunner {
  run<T>(work: () => Promise<T>): Promise<T> {
    return work();
  }
}

const NOW = new Date('2026-12-24T06:00:00.000Z');
const MINUTE = 60_000;
/** Hạn lượt chạy xa hơn mọi bước của test: chỉ test hạn giờ mới đặt hạn gần. */
const DEADLINE = new Date(NOW.getTime() + 60 * MINUTE);

function setup() {
  const clock = new FakeClock(NOW);
  const shipments = new InMemoryShipmentRepository();
  const ghn = new FakeGhnClient();
  const outbox = new RecordingOutbox();
  const runner = new InlineTransactionRunner();
  const orderOf = (shipmentId: string) => [...shipments.rows.values()].find((row) => row.id === shipmentId)!.orderId;
  const events = new InMemoryShipmentEventRepository(orderOf, () => clock.now());
  const creation = new ShipmentCreationService(
    shipments,
    new InMemoryAdministrativeUnitRepository([], []),
    new InMemoryGhnWardMappingRepository(),
    ghn,
    outbox,
    runner,
  );
  const service = new ShipmentPollingService(shipments, ghn, new ShipmentEventService(shipments, events, runner, clock), creation, clock);
  const add = (orderId: string, status: ShipmentStatus, ghnOrderCode: string | null, updatedAt = NOW) =>
    shipments.rows.set(orderId, {
      id: `shipment-${orderId}`,
      orderId,
      status,
      ghnOrderCode,
      codAmount: 0n,
      carrierFee: null,
      lastError: null,
      handedOverById: 'staff-1',
      updatedAt,
    });
  return { clock, shipments, ghn, outbox, events, service, add };
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe('ShipmentPollingService.pollShipments', () => {
  it('BR-SHP-06: records the GHN status of created shipments as a reconciliation event and hands back unknown creations', async () => {
    const { service, ghn, events, shipments, add } = setup();
    const code = ghn.seed('DH1');
    ghn.statuses.set(code, { status: 'delivered', updatedAt: new Date('2026-12-24T05:30:00.000Z') });
    add('order-1', ShipmentStatus.DELIVERING, code);
    add('order-2', ShipmentStatus.CREATION_UNKNOWN, null);
    add('order-3', ShipmentStatus.DELIVERED, 'GHN-DONE');

    const result = await service.pollShipments(50, DEADLINE);

    expect(result.accessDenied).toBe(false);
    expect(result.unknownCreations.map((shipment) => shipment.orderId)).toEqual(['order-2']);
    expect(ghn.lookups).toEqual([`code:${code}`]);
    expect(events.rows.map((row) => [row.source, row.ghnStatus, row.occurredAt.toISOString(), row.appliedAt])).toEqual([
      ['RECONCILIATION', 'delivered', '2026-12-24T05:30:00.000Z', null],
    ]);
    expect(shipments.rows.get('order-1')?.status).toBe(ShipmentStatus.DELIVERED);
  });

  it('BR-SHP-06: a temporary GHN failure backs off 15 minutes; the next answer resets the schedule', async () => {
    const { service, ghn, shipments, clock, add } = setup();
    add('order-1', ShipmentStatus.CREATED, ghn.seed('DH1'));
    ghn.lookupFailures.push('unavailable');

    await service.pollShipments(50, DEADLINE);
    expect(shipments.rows.get('order-1')).toMatchObject({ pollAttempts: 1, nextPollAt: new Date(NOW.getTime() + 15 * MINUTE) });
    await service.pollShipments(50, DEADLINE);
    expect(ghn.lookups).toHaveLength(1);

    clock.advance(15 * MINUTE);
    await service.pollShipments(50, DEADLINE);
    expect(shipments.rows.get('order-1')).toMatchObject({ pollAttempts: 0, nextPollAt: null });
  });

  it('BR-SHP-06: the tenth failure in a row stops polling the shipment with an error log', async () => {
    const { service, ghn, shipments, add } = setup();
    add('order-1', ShipmentStatus.CREATED, ghn.seed('DH1'));
    shipments.rows.get('order-1')!.pollAttempts = 9;
    ghn.lookupFailures.push('unavailable');
    const error = vi.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined);

    await service.pollShipments(50, DEADLINE);

    expect(shipments.rows.get('order-1')).toMatchObject({ pollAttempts: 10, nextPollAt: null });
    expect(error).toHaveBeenCalledWith(expect.stringContaining('shipment_reconciliation_gave_up: shipment shipment-order-1'));
    await service.pollShipments(50, DEADLINE);
    expect(ghn.lookups).toHaveLength(1);
  });

  it('BR-SHP-06: GHN not knowing a GHN code it gave stops polling that shipment with an error log', async () => {
    const { service, ghn, shipments, events, add } = setup();
    add('order-1', ShipmentStatus.DELIVERING, 'GHN-UNKNOWN');
    const error = vi.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined);

    await service.pollShipments(50, DEADLINE);

    expect(shipments.rows.get('order-1')).toMatchObject({ pollAttempts: 10, nextPollAt: null });
    expect(error).toHaveBeenCalledWith('shipment_reconciliation_gave_up: shipment shipment-order-1: GHN has no order GHN-UNKNOWN');
    expect(events.rows).toEqual([]);
    await service.pollShipments(50, DEADLINE);
    expect(ghn.lookups).toEqual(['code:GHN-UNKNOWN']);
  });

  it('BR-SHP-06: past the run deadline no new GHN lookup starts; the rest of the batch waits for the next run', async () => {
    const { service, ghn, shipments, clock, add } = setup();
    add('order-1', ShipmentStatus.CREATED, ghn.seed('DH1'));
    add('order-2', ShipmentStatus.CREATION_UNKNOWN, null);

    const result = await service.pollShipments(50, NOW);

    expect(ghn.lookups).toEqual([]);
    expect(result).toEqual({ accessDenied: false, unknownCreations: [] });
    expect(shipments.rows.get('order-1')?.pollAttempts).toBeUndefined();
    clock.advance(MINUTE);
    await service.pollShipments(50, new Date(clock.now().getTime() + MINUTE));
    expect(ghn.lookups).toHaveLength(1);
  });

  it('BR-SHP-06: GHN refusing access stops the whole run with an error log and changes no schedule', async () => {
    const { service, ghn, shipments, add } = setup();
    add('order-1', ShipmentStatus.CREATED, ghn.seed('DH1'));
    add('order-2', ShipmentStatus.CREATED, ghn.seed('DH2'));
    ghn.lookupFailures.push('denied');
    const error = vi.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined);

    await expect(service.pollShipments(50, DEADLINE)).resolves.toEqual({ accessDenied: true, unknownCreations: [] });

    expect(ghn.lookups).toHaveLength(1);
    expect(shipments.rows.get('order-1')?.pollAttempts).toBeUndefined();
    expect(error).toHaveBeenCalledWith(expect.stringContaining('shipment_reconciliation_access_denied'));
  });
});

describe('ShipmentPollingService.resolveUnknownCreation', () => {
  async function unknown(updatedAt = NOW) {
    const ctx = setup();
    ctx.add('order-1', ShipmentStatus.CREATION_UNKNOWN, null, updatedAt);
    const [shipment] = (await ctx.service.pollShipments(50, DEADLINE)).unknownCreations;
    return { ...ctx, shipment: shipment! };
  }

  it('BR-SHP-05: GHN knowing the order number makes the shipment created with its GHN code', async () => {
    const { service, ghn, shipments, outbox, shipment } = await unknown();
    const code = ghn.seed('DH1');

    await expect(service.resolveUnknownCreation(shipment, 'DH1')).resolves.toBe('created');

    expect(ghn.lookups).toEqual(['client:DH1']);
    expect(shipments.rows.get('order-1')).toMatchObject({ status: ShipmentStatus.CREATED, ghnOrderCode: code });
    expect(outbox.events.map((event) => event.type)).toEqual(['fulfillment.shipment-created']);
  });

  it('BR-SHP-05: GHN not knowing it waits until the shipment has not changed for 24 hours, then gives up', async () => {
    const recent = await unknown(new Date(NOW.getTime() - 24 * 60 * MINUTE + 1_000));
    await expect(recent.service.resolveUnknownCreation(recent.shipment, 'DH1')).resolves.toBe('waiting');

    const old = await unknown(new Date(NOW.getTime() - 24 * 60 * MINUTE));
    await expect(old.service.resolveUnknownCreation(old.shipment, 'DH1')).resolves.toBe('given_up');
    expect(old.shipments.rows.get('order-1')?.status).toBe(ShipmentStatus.CREATION_UNKNOWN);
  });

  it('BR-SHP-06: a temporary failure backs off; refused access is reported', async () => {
    const { service, ghn, shipments, shipment } = await unknown();
    ghn.lookupFailures.push('unavailable', 'denied');
    vi.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined);

    await expect(service.resolveUnknownCreation(shipment, 'DH1')).resolves.toBe('retry_later');
    expect(shipments.rows.get('order-1')?.pollAttempts).toBe(1);
    await expect(service.resolveUnknownCreation(shipment, 'DH1')).resolves.toBe('access_denied');
  });
});
