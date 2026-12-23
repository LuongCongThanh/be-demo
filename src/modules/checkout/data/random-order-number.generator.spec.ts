import { describe, expect, it } from 'vitest';
import { FakeClock } from '#src/infrastructure/clock/testing/fake-clock.js';
import { RandomOrderNumberGenerator } from '#src/modules/checkout/data/random-order-number.generator.js';

describe('RandomOrderNumberGenerator', () => {
  it('BR-ORD-03: the default generator gives FS<YYMM>- and 6 random characters, not sequential [TC-ORDNO-006]', () => {
    const generator = new RandomOrderNumberGenerator(new FakeClock(new Date('2027-03-31T23:59:59.999Z')));
    const numbers = Array.from({ length: 50 }, () => generator.next());

    for (const number of numbers) expect(number).toMatch(/^FS2703-[A-HJ-NP-Z2-9]{6}$/);
    expect(new Set(numbers).size).toBe(numbers.length);
    expect(numbers.toSorted()).not.toEqual(numbers);
  });
});
