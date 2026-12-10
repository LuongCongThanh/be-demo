import { describe, expect, it } from 'vitest';
import { invitationViewOf } from '#src/modules/auth/models/invitation.model.js';

const now = new Date('2026-12-10T10:00:00.000Z');
const token = (over: Record<string, unknown> = {}) => ({
  id: 't',
  userId: 's1',
  type: 'INVITATION' as const,
  expiresAt: new Date('2026-12-11T10:00:00.000Z'),
  usedAt: null,
  revokedAt: null,
  ...over,
});

describe('invitationViewOf', () => {
  it('BR-AUTH-02: an unused, unrevoked invitation before its expiry is PENDING', () => {
    expect(invitationViewOf(token(), now).status).toBe('PENDING');
  });

  it('US-1001 AC3: a used invitation is ACCEPTED even after its expiry', () => {
    expect(invitationViewOf(token({ usedAt: now, expiresAt: new Date('2026-12-01T00:00:00.000Z') }), now).status).toBe('ACCEPTED');
  });

  it('BR-AUTH-02: a revoked invitation (resent, email changed or disabled) is EXPIRED', () => {
    expect(invitationViewOf(token({ revokedAt: now }), now).status).toBe('EXPIRED');
  });

  it('BR-AUTH-02: an invitation at or past its expiry is EXPIRED', () => {
    expect(invitationViewOf(token({ expiresAt: now }), now)).toEqual({ status: 'EXPIRED', expiresAt: now });
  });
});
