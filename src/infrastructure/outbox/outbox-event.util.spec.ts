import { describe, expect, it } from 'vitest';
import { assertOutboxEvent, outboxDedupKey, outcomeAfterFailure, purgeCutoff, retryDelayMs } from '#src/infrastructure/outbox/outbox-event.util.js';
import type { OutboxEventInput } from '#src/infrastructure/outbox/outbox.port.js';

const AGGREGATE_ID = '0b9f2a52-0d55-4d37-9a27-2b4f7c3c1e11';
const NOW = new Date('2026-12-23T10:00:00.000Z');
const MINUTE = 60_000;
const DAY = 24 * 60 * MINUTE;

function event(overrides: Partial<OutboxEventInput> = {}): OutboxEventInput {
  return { type: 'ordering.order-placed', aggregateType: 'order', aggregateId: AGGREGATE_ID, payload: {}, ...overrides };
}

describe('assertOutboxEvent', () => {
  it.each([
    ['ids and codes', { orderId: AGGREGATE_ID, orderNumber: 'ORD-1', attempt: 1, paid: true }],
    ['a null value', { paymentId: null }],
  ])('04-data-flows §10: accepts a flat payload of %s', (_label, payload) => {
    expect(() => assertOutboxEvent(event({ payload }))).not.toThrow();
  });

  it.each([
    ['a nested object', { order: { id: AGGREGATE_ID } }],
    ['an array', { orderIds: [AGGREGATE_ID] }],
  ])('04-data-flows §10: refuses a payload with %s', (_label, payload) => {
    expect(() => assertOutboxEvent(event({ payload: payload as never }))).toThrow(/ids and codes/);
  });

  it.each(['ordering.order-placed', 'fulfillment.shipment-created', 'identity.email-verified'])(
    '04-data-flows §10: accepts the event type %s',
    (type) => {
      expect(() => assertOutboxEvent(event({ type }))).not.toThrow();
    },
  );

  it.each(['order-placed', 'Ordering.order-placed', 'ordering.', 'ordering.order_placed', 'a.b.c'])(
    '04-data-flows §10: refuses the event type %s',
    (type) => {
      expect(() => assertOutboxEvent(event({ type }))).toThrow(/<module>.<event-name>/);
    },
  );
});

describe('retryDelayMs / outcomeAfterFailure', () => {
  it.each([
    [1, 1 * MINUTE],
    [2, 2 * MINUTE],
    [9, 256 * MINUTE],
  ])('ADR 0007: after failure %i the row waits %i ms before the next try', (attempts, delay) => {
    expect(retryDelayMs(attempts)).toBe(delay);
    expect(outcomeAfterFailure(attempts, NOW)).toEqual({ status: 'PENDING', nextAttemptAt: new Date(NOW.getTime() + delay) });
  });

  it('ADR 0007: the backoff never waits more than 6 hours', () => {
    expect(retryDelayMs(20)).toBe(6 * 60 * MINUTE);
  });

  it('ADR 0007: the tenth failure ends the retries with FAILED, never DONE', () => {
    expect(outcomeAfterFailure(10, NOW)).toEqual({ status: 'FAILED' });
  });
});

describe('purgeCutoff', () => {
  it.each([
    [89, false],
    [90, false],
    [91, true],
  ])('business/06 §5: a DONE row processed %i days ago is past the cutoff: %s', (days, deleted) => {
    const processedAt = new Date(NOW.getTime() - days * DAY);
    expect(processedAt < purgeCutoff(NOW)).toBe(deleted);
  });
});

describe('outboxDedupKey', () => {
  it('04-data-flows §10: is the event id and the side effect, the same on every delivery', () => {
    expect(outboxDedupKey(AGGREGATE_ID, 'order-email')).toBe(`${AGGREGATE_ID}-order-email`);
  });
});
