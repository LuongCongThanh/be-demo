import { describe, expect, it } from 'vitest';
import { UnavailableError } from '#src/common/errors/business-errors.js';
import { OutboxConsumers, type OutboxConsumer } from '#src/infrastructure/outbox/outbox-consumer.port.js';
import { InMemoryAuditLog } from '#src/infrastructure/audit/testing/in-memory-audit-log.js';
import type { FulfillmentService } from '#src/modules/fulfillment/services/fulfillment.service.js';
import { ShipmentCancellationService } from '#src/modules/checkout/services/shipment-cancellation.service.js';
import type { AdminOrderRepository } from '#src/modules/checkout/services/contracts/admin-order.repository.js';
import { InMemoryOrderFlagRepository } from '#src/modules/checkout/testing/in-memory-order-flag.repository.js';

class FakeConsumers extends OutboxConsumers {
  registered: OutboxConsumer[] = [];
  register(consumer: OutboxConsumer): void {
    this.registered.push(consumer);
  }
  forType(type: string): readonly OutboxConsumer[] {
    return this.registered.filter((consumer) => consumer.type === type);
  }
}

const EVENT = { id: 'e1', type: 'ordering.order-cancelled', aggregateType: 'order', aggregateId: 'o1', payload: { orderId: 'o1' } };

function setup(cancelShipment: (orderId: string) => Promise<boolean>) {
  const consumers = new FakeConsumers();
  const flags = new InMemoryOrderFlagRepository();
  const orders = { lockById: async (id: string) => ({ id }) } as unknown as AdminOrderRepository;
  const fulfillment = { cancelShipment } as unknown as FulfillmentService;
  new ShipmentCancellationService(consumers, fulfillment, orders, flags, new InMemoryAuditLog().runner).onModuleInit();
  return { flags, handle: () => consumers.forType('ordering.order-cancelled')[0]!.handle(EVENT, 'key') };
}

describe('ShipmentCancellationService', () => {
  it('T14: a shipment GHN cancels leaves nothing for Staff [TC-SOPS-008]', async () => {
    const asked: string[] = [];
    const { flags, handle } = setup(async (orderId) => {
      asked.push(orderId);
      return true;
    });

    await handle();

    expect([asked, flags.flags]).toEqual([['o1'], []]);
  });

  it('T14: a shipment GHN refuses to cancel flags the order once, also when the event runs again [TC-SOPS-018]', async () => {
    const { flags, handle } = setup(async () => false);

    await handle();
    await handle();

    expect(flags.flags).toEqual([{ orderId: 'o1', type: 'SHIPMENT_EXCEPTION', details: { reason: 'ghn_cancel_refused' } }]);
  });

  it('T14: a temporary GHN error is thrown so the outbox tries again [TC-SOPS-008]', async () => {
    const { flags, handle } = setup(() => Promise.reject(new UnavailableError('GHN returned HTTP 500')));
    await expect(handle()).rejects.toBeInstanceOf(UnavailableError);
    expect(flags.flags).toEqual([]);
  });
});
