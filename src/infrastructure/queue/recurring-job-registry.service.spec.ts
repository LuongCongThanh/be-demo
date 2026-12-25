import { describe, expect, it } from 'vitest';
import { RecurringJobRegistry } from '#src/infrastructure/queue/recurring-job-registry.service.js';

describe('RecurringJobRegistry', () => {
  it('BR-SHP-06: lists jobs in registration order and refuses a second job with the same name', () => {
    const registry = new RecurringJobRegistry();
    const run = async () => undefined;
    registry.register({ name: 'a', everyMs: 60_000, run });
    registry.register({ name: 'b', everyMs: 900_000, run });

    expect(registry.list().map(({ name, everyMs }) => [name, everyMs])).toEqual([
      ['a', 60_000],
      ['b', 900_000],
    ]);
    expect(() => registry.register({ name: 'a', everyMs: 1_000, run })).toThrow('Recurring job a is already registered');
  });
});
