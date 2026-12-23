import { describe, expect, it } from 'vitest';
import { SystemClock } from '#src/infrastructure/clock/system-clock.js';
import { FakeClock } from '#src/infrastructure/clock/testing/fake-clock.js';

describe('Clock', () => {
  it('TC-CLOCK-001: SystemClock returns the system time', () => {
    const before = Date.now();
    const now = new SystemClock().now().getTime();
    expect(now).toBeGreaterThanOrEqual(before);
    expect(now).toBeLessThanOrEqual(Date.now());
  });

  it('TC-CLOCK-002: FakeClock returns the time it was set to, moves forward on advance and hands out a copy', () => {
    const clock = new FakeClock(new Date('2026-12-23T08:00:00.000Z'));
    expect(clock.now().toISOString()).toBe('2026-12-23T08:00:00.000Z');

    clock.advance(15 * 60 * 1000 - 1);
    expect(clock.now().toISOString()).toBe('2026-12-23T08:14:59.999Z');

    clock.set(new Date('2026-12-24T00:00:00.000Z'));
    const read = clock.now();
    read.setUTCFullYear(2000);
    expect(clock.now().toISOString()).toBe('2026-12-24T00:00:00.000Z');
  });
});
