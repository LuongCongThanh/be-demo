import { describe, expect, it, vi } from 'vitest';
import { ConflictError, InvalidInputError, UnauthenticatedError } from '#src/common/errors/business-errors.js';
import { GoogleLoginService, type GoogleLoginInput } from '#src/modules/auth/services/login/google-login.service.js';
import { EMAIL_IN_USE_MESSAGE } from '#src/modules/auth/models/auth-rules.js';

const INVALID_GOOGLE = new UnauthenticatedError('Invalid Google credentials');

function customer(overrides: Record<string, unknown> = {}) {
  return {
    id: 'user-1',
    email: 'user@example.com',
    fullName: 'User',
    passwordHash: 'hash',
    phone: '0912345678',
    role: 'CUSTOMER',
    status: 'ACTIVE',
    emailVerifiedAt: new Date(0),
    sessionVersion: 2,
    googleSubject: 'g-1',
    interfaceLocale: 'vi',
    emailLocale: 'vi',
    ...overrides,
  };
}

function createHarness(options: { found?: Record<string, unknown> | null; locked?: Record<string, unknown> | null; hasConsent?: boolean } = {}) {
  const steps: string[] = [];
  const found = options.found === undefined ? null : options.found;
  const locked = options.locked === undefined ? found : options.locked;
  const accounts = {
    findByGoogleSubjectOrEmail: vi.fn().mockResolvedValue(found),
    findById: vi.fn().mockImplementation(async () => (steps.push('lock'), locked)),
    createGoogleCustomer: vi.fn().mockImplementation(async (data: Record<string, unknown>) => {
      steps.push('create');
      return customer({ ...data, id: 'new-user', status: 'ACTIVE', passwordHash: null, phone: null });
    }),
    linkGoogle: vi.fn().mockImplementation(async (id: string, change: { googleSubject: string; activate: boolean; emailVerifiedAt: Date }) => {
      steps.push(change.activate ? 'activate' : 'link');
      return customer({
        ...locked,
        id,
        googleSubject: change.googleSubject,
        emailVerifiedAt: change.emailVerifiedAt,
        status: change.activate ? 'ACTIVE' : locked?.status,
      });
    }),
  };
  const google = {
    verify: vi.fn().mockResolvedValue({ subject: 'g-1', email: 'user@example.com', emailVerified: true, name: 'User' }),
  };
  const consents = {
    acceptsPolicyVersion: vi.fn((version: string) => version === 'v1'),
    hasDataProcessingConsent: vi.fn().mockResolvedValue(options.hasConsent ?? true),
    recordDataProcessingConsent: vi
      .fn()
      .mockImplementation(async (_id: string, _v: string, channel: string) => void steps.push(`consent-${channel}`)),
  };
  const emailTokens = { revokeUsable: vi.fn().mockImplementation(async () => void steps.push('revoke-link')) };
  const issuer = {
    issueLogin: vi.fn().mockImplementation(async (account: { id: string }) => {
      steps.push('issue');
      return { accessToken: 'at', rawRefreshToken: 'rt', user: { id: account.id } };
    }),
  };
  const transactionRunner = { run: vi.fn(async <T>(work: () => Promise<T>) => (steps.push('tx'), work())) };
  const config = { get: vi.fn().mockReturnValue('google-client-id') };

  const service = new GoogleLoginService(
    accounts as never,
    google as never,
    consents as never,
    emailTokens as never,
    issuer as never,
    transactionRunner as never,
    config as never,
  );
  return { service, steps, accounts, google, consents, emailTokens, issuer };
}

const withConsent: GoogleLoginInput = { idToken: 'id-token', consent: true, policyVersion: 'v1' };

async function expectConsentRequired(promise: Promise<unknown>) {
  const error = await promise.catch((e: unknown) => e);
  expect(error).toBeInstanceOf(InvalidInputError);
  expect((error as InvalidInputError).code).toBe('consent_required');
}

describe('GoogleLoginService.googleLogin', () => {
  it('rejects the backoffice surface with the generic error before verifying the idToken (US-1202 AC3)', async () => {
    const { service, google, accounts, issuer } = createHarness();

    await expect(service.googleLogin(withConsent, 'backoffice')).rejects.toThrow(INVALID_GOOGLE);
    expect(google.verify).not.toHaveBeenCalled();
    expect(accounts.findByGoogleSubjectOrEmail).not.toHaveBeenCalled();
    expect(issuer.issueLogin).not.toHaveBeenCalled();
  });

  it.each([
    ['an invalid token', null],
    ['an unverified Google email', { subject: 'g-1', email: 'user@example.com', emailVerified: false }],
    ['no subject', { email: 'user@example.com', emailVerified: true }],
  ])('rejects %s with the generic error and no code, before asking for consent', async (_label, identity) => {
    const { service, google, accounts } = createHarness();
    google.verify.mockResolvedValue(identity);

    const error = await service.googleLogin({ idToken: 'id-token' }, 'storefront').catch((e: unknown) => e);

    expect(error).toEqual(INVALID_GOOGLE);
    expect((error as UnauthenticatedError).code).toBeUndefined();
    expect(accounts.findByGoogleSubjectOrEmail).not.toHaveBeenCalled();
  });

  describe('a new email', () => {
    it('creates an ACTIVE Customer without password or phone, records SIGNUP consent and signs in, in one transaction', async () => {
      const { service, steps, accounts, consents, google } = createHarness();
      google.verify.mockResolvedValue({ subject: 'g-new', email: 'new@example.com', emailVerified: true, name: 'Lan' });

      const result = await service.googleLogin({ ...withConsent, locale: 'en' }, 'storefront');

      expect(accounts.createGoogleCustomer).toHaveBeenCalledWith({
        email: 'new@example.com',
        fullName: 'Lan',
        googleSubject: 'g-new',
        locale: 'en',
        emailVerifiedAt: expect.any(Date),
      });
      expect(consents.recordDataProcessingConsent).toHaveBeenCalledWith('new-user', 'v1', 'SIGNUP');
      expect(steps).toEqual(['tx', 'create', 'consent-SIGNUP', 'issue']);
      expect(result.user.id).toBe('new-user');
    });

    it('defaults the locale to vi and the name to the email', async () => {
      const { service, accounts, google } = createHarness();
      google.verify.mockResolvedValue({ subject: 'g-new', email: 'new@example.com', emailVerified: true });

      await service.googleLogin(withConsent, 'storefront');

      expect(accounts.createGoogleCustomer).toHaveBeenCalledWith(expect.objectContaining({ locale: 'vi', fullName: 'new@example.com' }));
    });

    it.each([
      ['no consent', { idToken: 'id-token' }],
      ['consent=false', { idToken: 'id-token', consent: false, policyVersion: 'v1' }],
      ['a policy version that is not accepted', { idToken: 'id-token', consent: true, policyVersion: 'old' }],
      ['no policy version', { idToken: 'id-token', consent: true }],
    ])('with %s gives 400 consent_required and creates nothing', async (_label, input) => {
      const { service, steps, consents } = createHarness();

      await expectConsentRequired(service.googleLogin(input, 'storefront'));
      expect(steps).toEqual([]);
      expect(consents.recordDataProcessingConsent).not.toHaveBeenCalled();
    });

    it('losing a concurrent create re-reads the winner and follows the existing-account rules', async () => {
      const winner = customer({ id: 'winner', status: 'ACTIVE', googleSubject: 'g-1' });
      const { service, accounts, consents } = createHarness();
      accounts.createGoogleCustomer.mockRejectedValue(new ConflictError(EMAIL_IN_USE_MESSAGE));
      accounts.findByGoogleSubjectOrEmail.mockResolvedValueOnce(null).mockResolvedValueOnce(winner);
      accounts.findById.mockResolvedValue(winner);

      const result = await service.googleLogin(withConsent, 'storefront');

      expect(result.user.id).toBe('winner');
      expect(consents.recordDataProcessingConsent).not.toHaveBeenCalledWith('winner', expect.anything(), 'ACCOUNT');
    });

    it('losing a concurrent create to a DISABLED account is the generic error', async () => {
      const winner = customer({ id: 'winner', status: 'DISABLED' });
      const { service, accounts } = createHarness();
      accounts.createGoogleCustomer.mockRejectedValue(new ConflictError(EMAIL_IN_USE_MESSAGE));
      accounts.findByGoogleSubjectOrEmail.mockResolvedValueOnce(null).mockResolvedValueOnce(winner);
      accounts.findById.mockResolvedValue(winner);

      await expect(service.googleLogin(withConsent, 'storefront')).rejects.toThrow(INVALID_GOOGLE);
    });
  });

  describe('a PENDING Customer', () => {
    const pending = () => customer({ status: 'PENDING', passwordHash: null, emailVerifiedAt: null, googleSubject: null });

    it('with consent evidence: links, activates, verifies the email, revokes the activation link and signs in from the locked row', async () => {
      const { service, steps, accounts, emailTokens, consents, issuer } = createHarness({ found: pending(), hasConsent: true });

      await service.googleLogin({ idToken: 'id-token' }, 'storefront');

      expect(accounts.findById).toHaveBeenCalledWith('user-1', { lockForUpdate: true });
      expect(accounts.linkGoogle).toHaveBeenCalledWith('user-1', { googleSubject: 'g-1', activate: true, emailVerifiedAt: expect.any(Date) });
      expect(emailTokens.revokeUsable).toHaveBeenCalledWith('user-1', 'ACTIVATION');
      expect(consents.recordDataProcessingConsent).not.toHaveBeenCalled();
      expect(steps).toEqual(['tx', 'lock', 'activate', 'revoke-link', 'issue']);
      expect(issuer.issueLogin).toHaveBeenCalledWith(expect.objectContaining({ status: 'ACTIVE', googleSubject: 'g-1' }));
    });

    it('without consent evidence but with consent: records ACCOUNT consent with the client version in the same transaction', async () => {
      const { service, steps, consents } = createHarness({ found: pending(), hasConsent: false });

      await service.googleLogin(withConsent, 'storefront');

      expect(consents.recordDataProcessingConsent).toHaveBeenCalledWith('user-1', 'v1', 'ACCOUNT');
      expect(steps).toEqual(['tx', 'lock', 'activate', 'revoke-link', 'consent-ACCOUNT', 'issue']);
    });

    it.each([
      ['no consent', { idToken: 'id-token' }],
      ['a policy version that is not accepted', { idToken: 'id-token', consent: true, policyVersion: 'old' }],
    ])('without consent evidence and %s: 400 consent_required, no link, activation, revocation or session', async (_label, input) => {
      const { service, accounts, emailTokens, issuer, consents } = createHarness({ found: pending(), hasConsent: false });

      await expectConsentRequired(service.googleLogin(input, 'storefront'));
      expect(accounts.linkGoogle).not.toHaveBeenCalled();
      expect(emailTokens.revokeUsable).not.toHaveBeenCalled();
      expect(consents.recordDataProcessingConsent).not.toHaveBeenCalled();
      expect(issuer.issueLogin).not.toHaveBeenCalled();
    });

    it('linked to another subject is the generic error before any consent question', async () => {
      const { service, accounts, consents } = createHarness({ found: { ...pending(), googleSubject: 'g-other' }, hasConsent: false });

      await expect(service.googleLogin({ idToken: 'id-token' }, 'storefront')).rejects.toThrow(INVALID_GOOGLE);
      expect(consents.hasDataProcessingConsent).not.toHaveBeenCalled();
      expect(accounts.linkGoogle).not.toHaveBeenCalled();
    });

    it('disabled between the lookup and the lock is the generic error, with no session', async () => {
      const { service, accounts, issuer } = createHarness({ found: pending(), locked: { ...pending(), status: 'DISABLED' } });

      await expect(service.googleLogin(withConsent, 'storefront')).rejects.toThrow(INVALID_GOOGLE);
      expect(accounts.linkGoogle).not.toHaveBeenCalled();
      expect(issuer.issueLogin).not.toHaveBeenCalled();
    });
  });

  describe('an ACTIVE Customer', () => {
    it('already linked: signs in from the locked row without writing or asking for consent', async () => {
      const { service, steps, accounts, consents } = createHarness({ found: customer() });

      await service.googleLogin({ idToken: 'id-token' }, 'storefront');

      expect(accounts.linkGoogle).not.toHaveBeenCalled();
      expect(consents.hasDataProcessingConsent).not.toHaveBeenCalled();
      expect(steps).toEqual(['tx', 'lock', 'issue']);
    });

    it('not linked yet: links the subject, keeps the password, and does not ask for consent again', async () => {
      const { service, accounts, consents, emailTokens } = createHarness({ found: customer({ googleSubject: null }), hasConsent: false });

      await service.googleLogin({ idToken: 'id-token' }, 'storefront');

      expect(accounts.linkGoogle).toHaveBeenCalledWith('user-1', { googleSubject: 'g-1', activate: false, emailVerifiedAt: new Date(0) });
      expect(consents.recordDataProcessingConsent).not.toHaveBeenCalled();
      expect(emailTokens.revokeUsable).not.toHaveBeenCalled();
    });

    it('linked to another subject is the generic error and the link is not overwritten', async () => {
      const { service, accounts } = createHarness({ found: customer({ googleSubject: 'g-other' }) });

      await expect(service.googleLogin(withConsent, 'storefront')).rejects.toThrow(INVALID_GOOGLE);
      expect(accounts.linkGoogle).not.toHaveBeenCalled();
    });

    it('with an unverified email keeps the existing 401 (legacy data, Ticket 104)', async () => {
      const { service, accounts } = createHarness({ found: customer({ emailVerifiedAt: null, googleSubject: null }) });

      await expect(service.googleLogin(withConsent, 'storefront')).rejects.toThrow(new UnauthenticatedError('Email is not verified'));
      expect(accounts.linkGoogle).not.toHaveBeenCalled();
    });
  });

  it.each([
    ['a DISABLED Customer', customer({ status: 'DISABLED' })],
    ['a STAFF account', customer({ role: 'STAFF' })],
    ['an ADMIN account', customer({ role: 'ADMIN' })],
  ])('%s is the generic error without a code, even without consent', async (_label, account) => {
    const { service, issuer, consents } = createHarness({ found: account, hasConsent: false });

    const error = await service.googleLogin({ idToken: 'id-token' }, 'storefront').catch((e: unknown) => e);

    expect(error).toEqual(INVALID_GOOGLE);
    expect((error as UnauthenticatedError).code).toBeUndefined();
    expect(consents.hasDataProcessingConsent).not.toHaveBeenCalled();
    expect(issuer.issueLogin).not.toHaveBeenCalled();
  });

  it('an account deleted between the lookup and the lock is the generic error', async () => {
    const { service, issuer } = createHarness({ found: customer(), locked: null });

    await expect(service.googleLogin(withConsent, 'storefront')).rejects.toThrow(INVALID_GOOGLE);
    expect(issuer.issueLogin).not.toHaveBeenCalled();
  });
});
