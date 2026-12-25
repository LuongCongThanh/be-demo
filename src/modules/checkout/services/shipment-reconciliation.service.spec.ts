import { describe, expect, it } from 'vitest';
import { FakeClock } from '#src/infrastructure/clock/testing/fake-clock.js';
import { RecurringJobRegistry } from '#src/infrastructure/queue/recurring-job-registry.service.js';
import type {
  FulfillmentService,
  PollResult,
  UnknownCreation,
  UnknownCreationResult,
} from '#src/modules/fulfillment/services/fulfillment.service.js';
import type { HandoverCompletionService } from '#src/modules/checkout/services/handover-completion.service.js';
import { ShipmentReconciliationService } from '#src/modules/checkout/services/shipment-reconciliation.service.js';
import type { AdminOrderRepository } from '#src/modules/checkout/services/contracts/admin-order.repository.js';

const NOW = new Date('2026-12-24T06:00:00.000Z');
/** Hạn lượt chạy: 60 giây sau lúc bắt đầu. */
const POLL = 'poll:2026-12-24T06:01:00.000Z';
const unknown = (orderId: string) => ({ orderId }) as UnknownCreation;

function setup(poll: PollResult, results: Record<string, UnknownCreationResult>, resolveTakesMs = 0) {
  const calls: string[] = [];
  const clock = new FakeClock(NOW);
  const fulfillment = {
    pollShipments: async (_limit: number, deadline: Date) => (calls.push(`poll:${deadline.toISOString()}`), poll),
    resolveUnknownCreation: async (shipment: UnknownCreation, orderNumber: string) => {
      calls.push(`resolve:${shipment.orderId}:${orderNumber}`);
      clock.advance(resolveTakesMs);
      return results[shipment.orderId]!;
    },
  };
  const orders = {
    findShipmentSource: async (orderId: string) => (orderId === 'missing' ? null : { id: orderId, orderNumber: `DH-${orderId}` }),
  };
  const handover = {
    completeCreatedShipment: async (orderId: string) => void calls.push(`t10:${orderId}`),
    recordFailure: async (orderId: string, error: string) => void calls.push(`failed:${orderId}:${error}`),
  };
  const recurring = new RecurringJobRegistry();
  const service = new ShipmentReconciliationService(
    recurring,
    orders as unknown as AdminOrderRepository,
    fulfillment as unknown as FulfillmentService,
    handover as unknown as HandoverCompletionService,
    clock,
  );
  return { service, calls, recurring };
}

describe('ShipmentReconciliationService', () => {
  it('BR-SHP-06: registers reconciliation every 15 minutes in the worker', () => {
    const { service, recurring } = setup({ accessDenied: false, unknownCreations: [] }, {});

    service.onModuleInit();

    expect(recurring.list().map(({ name, everyMs }) => [name, everyMs])).toEqual([['checkout.reconcile-shipments', 900_000]]);
  });

  it('T10, BR-SHP-05: resolves unknown creations by order number: created ships the order, given up records the failure with a flag', async () => {
    const { service, calls } = setup(
      { accessDenied: false, unknownCreations: [unknown('o1'), unknown('o2'), unknown('o3'), unknown('missing')] },
      { o1: 'created', o2: 'given_up', o3: 'waiting' },
    );

    await service.reconcile();

    expect(calls).toEqual([
      POLL,
      'resolve:o1:DH-o1',
      't10:o1',
      'resolve:o2:DH-o2',
      'failed:o2:GHN has no order for it 24 hours after the last attempt',
      'resolve:o3:DH-o3',
    ]);
  });

  it('BR-SHP-06: refused access stops the run before or between unknown creations', async () => {
    const denied = setup({ accessDenied: true, unknownCreations: [] }, {});
    await denied.service.reconcile();
    expect(denied.calls).toEqual([POLL]);

    const midway = setup({ accessDenied: false, unknownCreations: [unknown('o1'), unknown('o2')] }, { o1: 'access_denied', o2: 'created' });
    await midway.service.reconcile();
    expect(midway.calls).toEqual([POLL, 'resolve:o1:DH-o1']);
  });

  it('BR-SHP-06: the run starts no GHN lookup after its 60-second budget; the rest waits for the next run', async () => {
    const { service, calls } = setup(
      { accessDenied: false, unknownCreations: [unknown('o1'), unknown('o2')] },
      { o1: 'waiting', o2: 'created' },
      60_000,
    );

    await service.reconcile();

    expect(calls).toEqual([POLL, 'resolve:o1:DH-o1']);
  });
});
