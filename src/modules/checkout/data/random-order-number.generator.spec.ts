import { describe, expect, it } from 'vitest';
import { RandomOrderNumberGenerator } from '#src/modules/checkout/data/random-order-number.generator.js';

describe('RandomOrderNumberGenerator', () => {
  it('BR-ORD-03: the default generator gives FS<YYMM>- and 6 random characters, not sequential [TC-ORDNO-006]', () => {
    const generator = new RandomOrderNumberGenerator();
    const now = new Date();
    const month = `${String(now.getUTCFullYear()).slice(-2)}${String(now.getUTCMonth() + 1).padStart(2, '0')}`;
    const numbers = Array.from({ length: 50 }, () => generator.next());

    for (const number of numbers) expect(number).toMatch(new RegExp(`^FS${month}-[A-HJ-NP-Z2-9]{6}$`));
    expect(new Set(numbers).size).toBe(numbers.length);
    expect(numbers.toSorted()).not.toEqual(numbers);
  });
});
