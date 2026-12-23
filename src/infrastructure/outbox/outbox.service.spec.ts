import { describe, expect, it, vi } from 'vitest';
import { FakeClock } from '#src/infrastructure/clock/testing/fake-clock.js';
import type { PrismaTransactionHost } from '#src/infrastructure/database/cls-transaction-runner.js';
import { OutboxService } from '#src/infrastructure/outbox/outbox.service.js';

const NOW = new Date('2026-12-23T10:00:00.000Z');
const ORDER_ID = '0b9f2a52-0d55-4d37-9a27-2b4f7c3c1e11';
const EVENT = { type: 'ordering.order-placed', aggregateType: 'order', aggregateId: ORDER_ID, payload: { orderId: ORDER_ID } };

function setup(transactionActive: boolean) {
  const create = vi.fn().mockResolvedValue({ id: 'event-1' });
  const txHost = { isTransactionActive: () => transactionActive, tx: { outboxEvent: { create } } };
  const service = new OutboxService(txHost as unknown as PrismaTransactionHost, new FakeClock(NOW));
  return { service, create };
}

describe('OutboxService.publish', () => {
  it('ADR 0003: writes a PENDING row due now in the open transaction and returns its event id', async () => {
    const { service, create } = setup(true);

    await expect(service.publish(EVENT)).resolves.toBe('event-1');

    expect(create).toHaveBeenCalledWith({
      data: { type: EVENT.type, aggregateType: 'order', aggregateId: ORDER_ID, payload: { orderId: ORDER_ID }, nextAttemptAt: NOW },
      select: { id: true },
    });
  });

  it('ADR 0003: refuses to write when no transaction is open, so the row cannot commit apart from the domain change', async () => {
    const { service, create } = setup(false);

    await expect(service.publish(EVENT)).rejects.toThrow(/active transaction/);
    expect(create).not.toHaveBeenCalled();
  });

  it('04-data-flows §10: refuses a malformed event type before writing', async () => {
    const { service, create } = setup(true);

    await expect(service.publish({ ...EVENT, type: 'OrderPlaced' })).rejects.toThrow(/<module>.<event-name>/);
    expect(create).not.toHaveBeenCalled();
  });
});
