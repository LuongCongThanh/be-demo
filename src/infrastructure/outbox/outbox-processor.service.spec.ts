import { Logger } from '@nestjs/common';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { FakeClock } from '#src/infrastructure/clock/testing/fake-clock.js';
import type { OutboxConsumer } from '#src/infrastructure/outbox/outbox-consumer.port.js';
import { OutboxConsumerRegistry } from '#src/infrastructure/outbox/outbox-consumer-registry.service.js';
import { OutboxProcessorService } from '#src/infrastructure/outbox/outbox-processor.service.js';
import type { OutboxRow, OutboxStatus, OutboxStore } from '#src/infrastructure/outbox/outbox-store.port.js';

const NOW = new Date('2026-12-23T10:00:00.000Z');
const TYPE = 'ordering.order-placed';

function row(status: OutboxStatus, attempts = 0): OutboxRow {
  return { id: 'e1', type: TYPE, aggregateType: 'order', aggregateId: 'o1', payload: { orderId: 'o1' }, status, attempts };
}

function setup(found: OutboxRow | null, consumers: OutboxConsumer[]) {
  const store = {
    find: vi.fn(async () => found),
    markDone: vi.fn(async () => true),
    recordFailure: vi.fn(async () => true),
  };
  const registry = new OutboxConsumerRegistry();
  consumers.forEach((consumer) => registry.register(consumer));
  const processor = new OutboxProcessorService(store as unknown as OutboxStore, registry, new FakeClock(NOW));
  return { processor, store };
}

function consumer(sideEffect: string, fails = false): OutboxConsumer & { handle: ReturnType<typeof vi.fn> } {
  return {
    type: TYPE,
    sideEffect,
    handle: vi.fn(async () => {
      if (fails) throw new Error(`${sideEffect} failed`);
    }),
  };
}

afterEach(() => vi.restoreAllMocks());

describe('OutboxProcessorService.process', () => {
  it('ADR 0007: every consumer acknowledged → DONE with processed_at, each with its own stable dedup key', async () => {
    const email = consumer('order-email');
    const stats = consumer('stats');
    const { processor, store } = setup(row('ENQUEUED'), [email, stats]);

    await processor.process('e1');

    expect(email.handle).toHaveBeenCalledWith(expect.objectContaining({ id: 'e1', type: TYPE, payload: { orderId: 'o1' } }), 'e1-order-email');
    expect(stats.handle).toHaveBeenCalledWith(expect.anything(), 'e1-stats');
    expect(store.markDone).toHaveBeenCalledWith('e1', NOW);
    expect(store.recordFailure).not.toHaveBeenCalled();
  });

  it('ADR 0007: a failing consumer with retries left → PENDING again after a one minute backoff, not DONE', async () => {
    const { processor, store } = setup(row('ENQUEUED', 0), [consumer('order-email', true)]);

    await processor.process('e1');

    expect(store.recordFailure).toHaveBeenCalledWith('e1', 0, { status: 'PENDING', nextAttemptAt: new Date(NOW.getTime() + 60_000) });
    expect(store.markDone).not.toHaveBeenCalled();
  });

  it('ADR 0007: the tenth failure → FAILED and an error alert, never DONE', async () => {
    const alert = vi.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined);
    const { processor, store } = setup(row('ENQUEUED', 9), [consumer('order-email', true)]);

    await processor.process('e1');

    expect(store.recordFailure).toHaveBeenCalledWith('e1', 9, { status: 'FAILED' });
    expect(alert).toHaveBeenCalledWith(expect.stringMatching(/^outbox\.event\.failed eventId=e1 type=ordering\.order-placed attempts=10/));
    expect(store.markDone).not.toHaveBeenCalled();
  });

  it('ADR 0007: the tenth failure that no longer matches the row (another run already recorded it) raises no alert', async () => {
    const alert = vi.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined);
    const { processor, store } = setup(row('ENQUEUED', 9), [consumer('order-email', true)]);
    store.recordFailure.mockResolvedValueOnce(false);

    await processor.process('e1');

    expect(store.recordFailure).toHaveBeenCalledWith('e1', 9, { status: 'FAILED' });
    expect(alert).not.toHaveBeenCalled();
  });

  it('ADR 0007: a type with no consumer takes the retry path, never DONE', async () => {
    const { processor, store } = setup(row('PENDING', 2), []);

    await processor.process('e1');

    expect(store.recordFailure).toHaveBeenCalledWith('e1', 2, { status: 'PENDING', nextAttemptAt: new Date(NOW.getTime() + 4 * 60_000) });
    expect(store.markDone).not.toHaveBeenCalled();
  });

  it.each(['DONE', 'FAILED'] as const)('ADR 0007: a row already %s is skipped and no consumer runs', async (status) => {
    const email = consumer('order-email');
    const { processor, store } = setup(row(status), [email]);

    await processor.process('e1');

    expect(email.handle).not.toHaveBeenCalled();
    expect(store.markDone).not.toHaveBeenCalled();
    expect(store.recordFailure).not.toHaveBeenCalled();
  });

  it('ADR 0007: a row that no longer exists is skipped', async () => {
    const { processor, store } = setup(null, [consumer('order-email')]);

    await processor.process('missing');

    expect(store.markDone).not.toHaveBeenCalled();
  });
});
