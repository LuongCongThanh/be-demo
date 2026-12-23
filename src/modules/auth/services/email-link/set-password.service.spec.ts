import { describe, expect, it, vi } from 'vitest';
import { FakeClock } from '#src/infrastructure/clock/testing/fake-clock.js';
import { InvalidInputError } from '#src/common/errors/business-errors.js';
import { EMAIL_TOKEN_TTL_MS } from '#src/modules/auth/models/email-token.model.js';
import { SetPasswordService } from '#src/modules/auth/services/email-link/set-password.service.js';

const HOUR = 60 * 60 * 1000;

function token(overrides: Record<string, unknown> = {}) {
  return {
    id: 't1',
    userId: 'u1',
    type: 'PASSWORD_RESET',
    expiresAt: new Date(Date.now() + HOUR),
    usedAt: null,
    revokedAt: null,
    ...overrides,
  };
}

function account(overrides: Record<string, unknown> = {}) {
  return {
    id: 'u1',
    email: 'a@x.local',
    fullName: 'A',
    role: 'CUSTOMER',
    status: 'ACTIVE',
    sessionVersion: 3,
    emailVerifiedAt: new Date(0),
    ...overrides,
  };
}

function setup(found = token(), acc: Record<string, unknown> | null = account(), hasConsent = true, clock = new FakeClock()) {
  const steps: string[] = [];
  const consents = {
    hasDataProcessingConsent: vi.fn().mockResolvedValue(hasConsent),
    recordDataProcessingConsent: vi.fn().mockImplementation(async () => void steps.push('record-consent')),
  };
  const emailTokens = {
    findByHash: vi.fn().mockResolvedValue(found),
    consume: vi.fn().mockImplementation(async () => (steps.push('consume'), true)),
  };
  const accounts = {
    findById: vi.fn().mockResolvedValue(acc),
    setPasswordFromLink: vi.fn().mockImplementation(async (_id: string, change: { bumpSessionVersion: boolean }) => ({
      ...acc,
      sessionVersion: (acc?.sessionVersion as number) + (change.bumpSessionVersion ? 1 : 0),
    })),
  };
  const refreshTokens = { revokeRefreshTokensOf: vi.fn().mockImplementation(async () => void steps.push('revoke-refresh')) };
  const passwords = { hash: vi.fn().mockImplementation(async () => (steps.push('hash'), 'new-hash')) };
  const tokenService = { hashRawToken: vi.fn((raw: string) => `hash-of-${raw}`) };
  const issuer = { issueLogin: vi.fn().mockImplementation(async () => (steps.push('issue'), { accessToken: 'at', rawRefreshToken: 'rt' })) };
  const transactionRunner = { run: vi.fn(async <T>(work: () => Promise<T>) => (steps.push('tx'), work())) };
  const service = new SetPasswordService(
    accounts as never,
    consents as never,
    emailTokens as never,
    refreshTokens as never,
    passwords as never,
    tokenService as never,
    issuer as never,
    transactionRunner as never,
    clock,
  );
  return { service, steps, consents, emailTokens, accounts, refreshTokens, issuer };
}

const input = { token: 'raw', password: 'NewAbcde@123456789' };

async function expectInvalidLink(promise: Promise<unknown>) {
  const error = await promise.catch((e: unknown) => e);
  expect(error).toBeInstanceOf(InvalidInputError);
  expect(error).toMatchObject({ code: 'invalid_link' });
}

describe('SetPasswordService.setPassword', () => {
  it('resets the password: bumps session_version, revokes refresh tokens and signs in with the new version', async () => {
    const h = setup();

    await expect(h.service.setPassword(input)).resolves.toEqual({ accessToken: 'at', rawRefreshToken: 'rt' });

    expect(h.steps).toEqual(['hash', 'tx', 'consume', 'revoke-refresh', 'issue']);
    expect(h.accounts.findById).toHaveBeenCalledWith('u1', { lockForUpdate: true });
    expect(h.accounts.setPasswordFromLink).toHaveBeenCalledWith('u1', {
      passwordHash: 'new-hash',
      activate: false,
      bumpSessionVersion: true,
      emailVerifiedAt: new Date(0),
    });
    expect(h.refreshTokens.revokeRefreshTokensOf).toHaveBeenCalledWith(['u1']);
    expect(h.issuer.issueLogin).toHaveBeenCalledWith(expect.objectContaining({ sessionVersion: 4 }));
  });

  it('BR-AUTH-02: activates a PENDING Customer, verifies the email and does not touch existing sessions', async () => {
    const h = setup(token({ type: 'ACTIVATION' }), account({ status: 'PENDING', emailVerifiedAt: null }));

    await h.service.setPassword(input);

    expect(h.accounts.setPasswordFromLink).toHaveBeenCalledWith('u1', {
      passwordHash: 'new-hash',
      activate: true,
      bumpSessionVersion: false,
      emailVerifiedAt: expect.any(Date),
    });
    expect(h.refreshTokens.revokeRefreshTokensOf).not.toHaveBeenCalled();
  });

  it('marks the email verified when a reset link is used on an unverified ACTIVE account', async () => {
    const h = setup(token(), account({ emailVerifiedAt: null }));

    await h.service.setPassword(input);

    expect(h.accounts.setPasswordFromLink.mock.calls[0][1].emailVerifiedAt).toBeInstanceOf(Date);
  });

  it.each([
    ['unknown', null, account()],
    ['already used', token({ usedAt: new Date() }), account()],
    ['revoked by a newer link', token({ revokedAt: new Date() }), account()],
    ['expired', token({ expiresAt: new Date(Date.now() - 1) }), account()],
    ['for an account that no longer exists', token(), null],
    ['a reset link on a PENDING account', token(), account({ status: 'PENDING' })],
    ['a reset link on a DISABLED account', token(), account({ status: 'DISABLED' })],
    ['an activation link on an ACTIVE account', token({ type: 'ACTIVATION' }), account()],
    ['an activation link on a PENDING Staff account', token({ type: 'ACTIVATION' }), account({ role: 'STAFF', status: 'PENDING' })],
  ])('BR-AUTH-02, BR-AUTH-04: rejects a link that is %s with invalid_link and changes nothing', async (_label, found, acc) => {
    const h = setup(found as never, acc);

    await expectInvalidLink(h.service.setPassword(input));

    expect(h.emailTokens.consume).not.toHaveBeenCalled();
    expect(h.accounts.setPasswordFromLink).not.toHaveBeenCalled();
    expect(h.issuer.issueLogin).not.toHaveBeenCalled();
  });

  it('BR-AUTH-02, BR-AUTH-04: rejects with invalid_link when another request consumed the link first', async () => {
    const h = setup();
    h.emailTokens.consume.mockResolvedValue(false);

    await expectInvalidLink(h.service.setPassword(input));

    expect(h.accounts.setPasswordFromLink).not.toHaveBeenCalled();
    expect(h.issuer.issueLogin).not.toHaveBeenCalled();
  });

  it('re-reads the link after locking the account, so a link used meanwhile is rejected', async () => {
    const h = setup();
    h.emailTokens.findByHash.mockResolvedValueOnce(token()).mockResolvedValueOnce(token({ usedAt: new Date() }));

    await expectInvalidLink(h.service.setPassword(input));

    expect(h.emailTokens.consume).not.toHaveBeenCalled();
  });
});

describe('SetPasswordService.setPassword — link expiry by the clock', () => {
  const ISSUED = new Date('2026-12-23T08:00:00.000Z');
  const links = [
    ['an activation link (24 h)', 'ACTIVATION', { status: 'PENDING', emailVerifiedAt: null }],
    ['an invitation (24 h)', 'INVITATION', { role: 'STAFF', status: 'PENDING', emailVerifiedAt: null }],
    ['a password reset link (1 h)', 'PASSWORD_RESET', {}],
  ] as const;

  function expiringLink(type: (typeof links)[number][1], acc: Record<string, unknown>, ageMs: (ttl: number) => number) {
    const ttl = EMAIL_TOKEN_TTL_MS[type];
    const clock = new FakeClock(new Date(ISSUED.getTime() + ageMs(ttl)));
    return setup(token({ type, expiresAt: new Date(ISSUED.getTime() + ttl) }), account(acc), true, clock);
  }

  it.each(links)('BR-AUTH-02, BR-AUTH-04: %s still works 1 ms before its TTL ends [TC-CLOCK-011]', async (_label, type, acc) => {
    const h = expiringLink(type, acc, (ttl) => ttl - 1);

    await expect(h.service.setPassword(input)).resolves.toEqual({ accessToken: 'at', rawRefreshToken: 'rt' });
    expect(h.emailTokens.consume).toHaveBeenCalledOnce();
  });

  it.each(links)('BR-AUTH-02, BR-AUTH-04: %s is invalid_link once its TTL has passed [TC-CLOCK-011]', async (_label, type, acc) => {
    const h = expiringLink(type, acc, (ttl) => ttl);

    await expectInvalidLink(h.service.setPassword(input));
    expect(h.emailTokens.consume).not.toHaveBeenCalled();
    expect(h.issuer.issueLogin).not.toHaveBeenCalled();
  });
});

describe('SetPasswordService.setPassword — consent on activation (Ticket 103)', () => {
  const activation = () => token({ type: 'ACTIVATION' });
  const pending = () => account({ status: 'PENDING', emailVerifiedAt: null });

  async function expectConsentRequired(promise: Promise<unknown>) {
    const error = await promise.catch((e: unknown) => e);
    expect(error).toBeInstanceOf(InvalidInputError);
    expect(error).toMatchObject({ code: 'consent_required' });
  }

  it('activates without asking again when the account already has consent evidence', async () => {
    const h = setup(activation(), pending(), true);

    await h.service.setPassword(input);

    expect(h.consents.recordDataProcessingConsent).not.toHaveBeenCalled();
    expect(h.issuer.issueLogin).toHaveBeenCalled();
  });

  it.each([
    ['no consent field', {}],
    ['consent=false', { consent: false }],
  ])('rejects %s with consent_required and leaves the link unused', async (_label, extra) => {
    const h = setup(activation(), pending(), false);

    await expectConsentRequired(h.service.setPassword({ ...input, ...extra }));

    expect(h.emailTokens.consume).not.toHaveBeenCalled();
    expect(h.accounts.setPasswordFromLink).not.toHaveBeenCalled();
    expect(h.consents.recordDataProcessingConsent).not.toHaveBeenCalled();
    expect(h.issuer.issueLogin).not.toHaveBeenCalled();
  });

  it('records ACCOUNT consent in the same transaction, before signing in', async () => {
    const h = setup(activation(), pending(), false);

    await h.service.setPassword({ ...input, consent: true });

    expect(h.consents.recordDataProcessingConsent).toHaveBeenCalledWith('u1', 'ACCOUNT');
    expect(h.steps).toEqual(['hash', 'tx', 'consume', 'record-consent', 'issue']);
  });

  it('checks the link before consent: a bad link is invalid_link even without consent', async () => {
    const h = setup(token({ type: 'ACTIVATION', usedAt: new Date() }), pending(), false);

    await expectInvalidLink(h.service.setPassword(input));

    expect(h.consents.hasDataProcessingConsent).not.toHaveBeenCalled();
  });

  it('US-1201: accepts an invitation: activates the PENDING Staff, verifies the email, signs in, asks for no consent', async () => {
    const h = setup(token({ type: 'INVITATION' }), account({ role: 'STAFF', status: 'PENDING', emailVerifiedAt: null }), false);

    await h.service.setPassword(input);

    expect(h.consents.hasDataProcessingConsent).not.toHaveBeenCalled();
    expect(h.accounts.setPasswordFromLink).toHaveBeenCalledWith('u1', {
      passwordHash: 'new-hash',
      activate: true,
      bumpSessionVersion: false,
      emailVerifiedAt: expect.any(Date),
    });
    expect(h.refreshTokens.revokeRefreshTokensOf).not.toHaveBeenCalled();
    expect(h.steps).toEqual(['hash', 'tx', 'consume', 'issue']);
  });

  it.each([
    ['a Customer', { role: 'CUSTOMER', status: 'PENDING' }],
    ['an ACTIVE Staff', { role: 'STAFF', status: 'ACTIVE' }],
    ['a DISABLED Staff', { role: 'STAFF', status: 'DISABLED' }],
  ])('rejects an invitation link on %s with invalid_link', async (_label, acc) => {
    const h = setup(token({ type: 'INVITATION' }), account(acc));
    await expectInvalidLink(h.service.setPassword(input));
    expect(h.emailTokens.consume).not.toHaveBeenCalled();
  });

  it('never asks for consent on a password reset link', async () => {
    const h = setup(token(), account(), false);

    await h.service.setPassword(input);

    expect(h.consents.hasDataProcessingConsent).not.toHaveBeenCalled();
    expect(h.consents.recordDataProcessingConsent).not.toHaveBeenCalled();
  });
});
