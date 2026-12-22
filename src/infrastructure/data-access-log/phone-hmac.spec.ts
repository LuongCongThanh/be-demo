import { describe, expect, it } from 'vitest';
import { phoneHmac } from '#src/infrastructure/data-access-log/phone-hmac.js';

const SECRET = 'k'.repeat(32);

describe('phoneHmac', () => {
  it('CMP-07: the same number written with spaces or dashes gives the same HMAC (AC03)', () => {
    expect(phoneHmac('091 234-5678', SECRET)).toBe(phoneHmac('0912345678', SECRET));
    expect(phoneHmac('  0912345678 ', SECRET)).toBe(phoneHmac('0912345678', SECRET));
  });

  it('CMP-07: another number or another key gives another HMAC (AC03)', () => {
    expect(phoneHmac('0912345679', SECRET)).not.toBe(phoneHmac('0912345678', SECRET));
    expect(phoneHmac('0912345678', 'j'.repeat(32))).not.toBe(phoneHmac('0912345678', SECRET));
  });

  it('CMP-07: the HMAC is 64 hex characters and never holds the raw number (AC03)', () => {
    const hmac = phoneHmac('+84912345678', SECRET);

    expect(hmac).toMatch(/^[0-9a-f]{64}$/);
    expect(hmac).not.toContain('912345678');
  });
});
