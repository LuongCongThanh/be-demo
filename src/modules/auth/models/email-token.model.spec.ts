import { describe, expect, it } from 'vitest';
import { accountAcceptsToken, isUsable } from '#src/modules/auth/models/email-token.model.js';

const now = new Date('2026-12-09T12:00:00.000Z');

function token(expiresAt: Date, overrides: { usedAt?: Date; revokedAt?: Date } = {}) {
  return { id: 't', userId: 'u', type: 'PASSWORD_RESET' as const, expiresAt, usedAt: null, revokedAt: null, ...overrides };
}

describe('isUsable', () => {
  it('accepts a link until the last millisecond before expiry', () => {
    expect(isUsable(token(new Date(now.getTime() + 1)), now)).toBe(true);
  });

  it('rejects a link exactly at its expiry instant', () => {
    expect(isUsable(token(now), now)).toBe(false);
  });

  it('rejects a used or revoked link even before expiry', () => {
    const later = new Date(now.getTime() + 60_000);
    expect(isUsable(token(later, { usedAt: now }), now)).toBe(false);
    expect(isUsable(token(later, { revokedAt: now }), now)).toBe(false);
  });
});

describe('accountAcceptsToken', () => {
  it.each([
    ['ACTIVATION', 'CUSTOMER', 'PENDING', true],
    ['ACTIVATION', 'CUSTOMER', 'ACTIVE', false],
    ['ACTIVATION', 'STAFF', 'PENDING', false],
    ['PASSWORD_RESET', 'STAFF', 'ACTIVE', true],
    ['PASSWORD_RESET', 'CUSTOMER', 'PENDING', false],
    ['PASSWORD_RESET', 'ADMIN', 'DISABLED', false],
  ] as const)('%s for a %s %s account → %s', (type, role, status, expected) => {
    expect(accountAcceptsToken(type, { role, status })).toBe(expected);
  });
});
