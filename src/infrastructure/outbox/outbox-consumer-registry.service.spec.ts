import { describe, expect, it } from 'vitest';
import type { OutboxConsumer } from '#src/infrastructure/outbox/outbox-consumer.port.js';
import { OutboxConsumerRegistry } from '#src/infrastructure/outbox/outbox-consumer-registry.service.js';

function consumer(type: string, sideEffect: string): OutboxConsumer {
  return { type, sideEffect, handle: async () => undefined };
}

describe('OutboxConsumerRegistry', () => {
  it('04-data-flows §10: finds every consumer of an event type in registration order', () => {
    const registry = new OutboxConsumerRegistry();
    const email = consumer('ordering.order-cancelled', 'order-email');
    const shipment = consumer('ordering.order-cancelled', 'cancel-shipment');
    registry.register(email);
    registry.register(shipment);
    registry.register(consumer('ordering.order-placed', 'order-email'));

    expect(registry.forType('ordering.order-cancelled')).toEqual([email, shipment]);
    expect(registry.forType('ordering.order-expired')).toEqual([]);
  });

  it('04-data-flows §10: refuses a second consumer with the same type and side effect', () => {
    const registry = new OutboxConsumerRegistry();
    registry.register(consumer('ordering.order-placed', 'order-email'));

    expect(() => registry.register(consumer('ordering.order-placed', 'order-email'))).toThrow(/already registered/);
  });
});
