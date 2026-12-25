import { describe, expect, it } from 'vitest';
import { MAX_POLL_ATTEMPTS, isCreationGivenUp, nextPollAt } from '#src/modules/fulfillment/models/shipment-polling.model.js';

const NOW = new Date('2026-12-24T03:00:00.000Z');
const MINUTE = 60_000;

describe('nextPollAt (fulfillment §10.1, spec 128 Q12)', () => {
  it('BR-SHP-06: after a temporary GHN failure polls again after 15, 30, 60, 120 then every 240 minutes', () => {
    const delays = Array.from({ length: MAX_POLL_ATTEMPTS - 1 }, (_, index) => (nextPollAt(index + 1, NOW)!.getTime() - NOW.getTime()) / MINUTE);

    expect(delays).toEqual([15, 30, 60, 120, 240, 240, 240, 240, 240]);
  });

  it('BR-SHP-06: the nine waits before the tenth failure fit in 24 hours, and the tenth failure stops polling', () => {
    const total = Array.from({ length: MAX_POLL_ATTEMPTS - 1 }, (_, index) => nextPollAt(index + 1, NOW)!.getTime() - NOW.getTime());

    expect(total.reduce((sum, delay) => sum + delay, 0)).toBeLessThanOrEqual(24 * 60 * MINUTE);
    expect(nextPollAt(MAX_POLL_ATTEMPTS, NOW)).toBeNull();
  });
});

describe('isCreationGivenUp (business/05 §4.5, spec 128 Q2)', () => {
  it('BR-SHP-05: a shipment GHN does not know is given up 24 hours after it last changed, not a second sooner', () => {
    const changedAt = new Date(NOW.getTime() - 24 * 60 * MINUTE);

    expect(isCreationGivenUp(changedAt, NOW)).toBe(true);
    expect(isCreationGivenUp(new Date(changedAt.getTime() + 1_000), NOW)).toBe(false);
  });
});
