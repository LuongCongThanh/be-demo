import { describe, expect, it } from 'vitest';
import { phoneQueryOf } from '#src/modules/checkout/models/admin-order-search.js';

describe('phoneQueryOf', () => {
  it.each([
    ['0912345678', '0912345678'],
    [' 091 234-5678 ', '091 234-5678'],
    ['+84912345678', '+84912345678'],
  ])('CMP-07 (AC02): %j is a phone search', (q, phone) => {
    expect(phoneQueryOf(q)).toBe(phone);
  });

  it.each([undefined, '', '   ', 'FS2612-7K3QZD', 'fs2612-7k3qzd', '--', '+'])('CMP-07 (AC02): %j is not a phone search', (q) => {
    expect(phoneQueryOf(q)).toBeNull();
  });
});
