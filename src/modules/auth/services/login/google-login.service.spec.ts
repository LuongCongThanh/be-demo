import { describe, expect, it, vi } from 'vitest';
import { FakeClock } from '#src/infrastructure/clock/testing/fake-clock.js';
import { ConflictError, InvalidInputError, UnauthenticatedError } from '#src/common/errors/business-errors.js';
import { GoogleLoginService, type GoogleLoginInput } from '#src/modules/auth/services/login/google-login.service.js';
import { EMAIL_IN_USE_MESSAGE } from '#src/modules/auth/models/auth-rules.js';
import { InMemoryConsentEvidence } from '#src/modules/auth/testing/in-memory-consent-evidence.js';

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

function createHarness(
  options: { found?: Record<string, unknown> | null; locked?: Record<string, unknown> | null; hasConsent?: boolean; hasMarketing?: boolean } = {},
) {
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
  // Seeded evidence of the found account: data-processing consent (default yes) and an earlier marketing choice.
  const consents = new InMemoryConsentEvidence(steps);
  const accountId = String(found?.id ?? 'user-1');
  if (options.hasConsent ?? true) consents.seed({ accountId, purpose: 'DATA_PROCESSING', granted: true, channel: 'SIGNUP' });
  if (options.hasMarketing) consents.seed({ accountId, purpose: 'MARKETING_EMAIL', granted: true, channel: 'SIGNUP' });
  const seeded = consents.rows.length;
  /** Evidence written by the request under test. */
  const writes = () => consents.rows.slice(seeded);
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
    consents,
    emailTokens as never,
    issuer as never,
    transactionRunner as never,
    config as never,
    new FakeClock(),
  );
  return { service, steps, accounts, google, consents, writes, emailTokens, issuer };
}

const withConsent: GoogleLoginInput = { idToken: 'id-token', consent: true };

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
      const { service, steps, accounts, writes, google } = createHarness();
      google.verify.mockResolvedValue({ subject: 'g-new', email: 'new@example.com', emailVerified: true, name: 'Lan' });

      const result = await service.googleLogin({ ...withConsent, locale: 'en' }, 'storefront');

      expect(accounts.createGoogleCustomer).toHaveBeenCalledWith({
        email: 'new@example.com',
        fullName: 'Lan',
        googleSubject: 'g-new',
        locale: 'en',
        emailVerifiedAt: expect.any(Date),
      });
      expect(writes()).toEqual([{ accountId: 'new-user', purpose: 'DATA_PROCESSING', granted: true, channel: 'SIGNUP' }]);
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
      ['consent=false', { idToken: 'id-token', consent: false }],
    ])('with %s gives 400 consent_required and creates nothing', async (_label, input) => {
      const { service, steps, writes } = createHarness();

      await expectConsentRequired(service.googleLogin(input, 'storefront'));
      expect(steps).toEqual([]);
      expect(writes()).toEqual([]);
    });

    it('losing a concurrent create re-reads the winner and follows the existing-account rules', async () => {
      const winner = customer({ id: 'winner', status: 'ACTIVE', googleSubject: 'g-1' });
      const { service, accounts, writes } = createHarness();
      accounts.createGoogleCustomer.mockRejectedValue(new ConflictError(EMAIL_IN_USE_MESSAGE));
      accounts.findByGoogleSubjectOrEmail.mockResolvedValueOnce(null).mockResolvedValueOnce(winner);
      accounts.findById.mockResolvedValue(winner);

      const result = await service.googleLogin(withConsent, 'storefront');

      expect(result.user.id).toBe('winner');
      expect(writes()).toEqual([]);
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
      const { service, steps, accounts, emailTokens, writes, issuer } = createHarness({ found: pending(), hasConsent: true });

      await service.googleLogin({ idToken: 'id-token' }, 'storefront');

      expect(accounts.findById).toHaveBeenCalledWith('user-1', { lockForUpdate: true });
      expect(accounts.linkGoogle).toHaveBeenCalledWith('user-1', { googleSubject: 'g-1', activate: true, emailVerifiedAt: expect.any(Date) });
      expect(emailTokens.revokeUsable).toHaveBeenCalledWith('user-1', 'ACTIVATION');
      expect(writes()).toEqual([]);
      expect(steps).toEqual(['tx', 'lock', 'activate', 'revoke-link', 'issue']);
      expect(issuer.issueLogin).toHaveBeenCalledWith(expect.objectContaining({ status: 'ACTIVE', googleSubject: 'g-1' }));
    });

    it('without consent evidence but with consent: records ACCOUNT consent with the client version in the same transaction', async () => {
      const { service, steps, writes } = createHarness({ found: pending(), hasConsent: false });

      await service.googleLogin(withConsent, 'storefront');

      expect(writes()).toEqual([{ accountId: 'user-1', purpose: 'DATA_PROCESSING', granted: true, channel: 'ACCOUNT' }]);
      expect(steps).toEqual(['tx', 'lock', 'activate', 'revoke-link', 'consent-ACCOUNT', 'issue']);
    });

    it.each([['no consent', { idToken: 'id-token' }]])(
      'without consent evidence and %s: 400 consent_required, no link, activation, revocation or session',
      async (_label, input) => {
        const { service, accounts, emailTokens, issuer, writes } = createHarness({ found: pending(), hasConsent: false });

        await expectConsentRequired(service.googleLogin(input, 'storefront'));
        expect(accounts.linkGoogle).not.toHaveBeenCalled();
        expect(emailTokens.revokeUsable).not.toHaveBeenCalled();
        expect(writes()).toEqual([]);
        expect(issuer.issueLogin).not.toHaveBeenCalled();
      },
    );

    it('linked to another subject is the generic error before any consent question', async () => {
      const { service, accounts, consents } = createHarness({ found: { ...pending(), googleSubject: 'g-other' }, hasConsent: false });

      await expect(service.googleLogin({ idToken: 'id-token' }, 'storefront')).rejects.toThrow(INVALID_GOOGLE);
      expect(consents.lookups).toEqual([]);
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
      expect(consents.lookups).toEqual([]);
      expect(steps).toEqual(['tx', 'lock', 'issue']);
    });

    it('not linked yet: links the subject, keeps the password, and does not ask for consent again', async () => {
      const { service, accounts, writes, emailTokens } = createHarness({ found: customer({ googleSubject: null }), hasConsent: false });

      await service.googleLogin({ idToken: 'id-token' }, 'storefront');

      expect(accounts.linkGoogle).toHaveBeenCalledWith('user-1', { googleSubject: 'g-1', activate: false, emailVerifiedAt: new Date(0) });
      expect(writes()).toEqual([]);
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

  describe('the marketing email choice (Ticket 112)', () => {
    it('CMP-03, US-509 AC1: a new account with marketingConsent=false records a SIGNUP marketing row after the consent, in the same transaction', async () => {
      const { service, steps, consents, writes } = createHarness();

      await service.googleLogin({ ...withConsent, marketingConsent: false }, 'storefront');

      expect(writes()).toEqual([
        { accountId: 'new-user', purpose: 'DATA_PROCESSING', granted: true, channel: 'SIGNUP' },
        { accountId: 'new-user', purpose: 'MARKETING_EMAIL', granted: false, channel: 'SIGNUP' },
      ]);
      expect(consents.lookups).toEqual([]);
      expect(steps).toEqual(['tx', 'create', 'consent-SIGNUP', 'marketing-false-SIGNUP', 'issue']);
    });

    it('CMP-03, US-509 AC1: a new account without marketingConsent records no marketing row', async () => {
      const { service, consents } = createHarness();

      await service.googleLogin(withConsent, 'storefront');

      expect(consents.marketingOf('new-user')).toEqual([]);
    });

    it('CMP-03, US-509 AC1: a new account sending marketingConsent without consent still gets consent_required and no marketing row', async () => {
      const { service, writes } = createHarness();

      await expectConsentRequired(service.googleLogin({ idToken: 'id-token', marketingConsent: true }, 'storefront'));
      expect(writes()).toEqual([]);
    });

    it.each([
      ['an ACTIVE linked Customer', customer()],
      ['an ACTIVE Customer not linked yet', customer({ googleSubject: null })],
      ['a PENDING Customer', customer({ status: 'PENDING', emailVerifiedAt: null, googleSubject: null })],
    ])('CMP-03, US-509 AC1: %s without a choice records an ACCOUNT marketing row before signing in', async (_label, account) => {
      const { service, steps, consents } = createHarness({ found: account, hasMarketing: false });

      await service.googleLogin({ idToken: 'id-token', marketingConsent: true }, 'storefront');

      expect(consents.marketingOf('user-1')).toEqual([{ accountId: 'user-1', purpose: 'MARKETING_EMAIL', granted: true, channel: 'ACCOUNT' }]);
      expect(steps.slice(-2)).toEqual(['marketing-true-ACCOUNT', 'issue']);
    });

    it('CMP-03, US-509 AC1: a PENDING account without data-processing consent sending only marketingConsent gets consent_required and no marketing row', async () => {
      const pending = customer({ status: 'PENDING', passwordHash: null, emailVerifiedAt: null, googleSubject: null });
      const { service, writes, issuer } = createHarness({ found: pending, hasConsent: false });

      await expectConsentRequired(service.googleLogin({ idToken: 'id-token', marketingConsent: true }, 'storefront'));

      expect(writes()).toEqual([]);
      expect(issuer.issueLogin).not.toHaveBeenCalled();
    });

    it('CMP-03, US-509 AC1: an existing account with a choice keeps it and still signs in', async () => {
      const { service, consents, issuer } = createHarness({ found: customer(), hasMarketing: true });

      await service.googleLogin({ idToken: 'id-token', marketingConsent: false }, 'storefront');

      expect(consents.marketingOf('user-1')).toEqual([{ accountId: 'user-1', purpose: 'MARKETING_EMAIL', granted: true, channel: 'SIGNUP' }]);
      expect(issuer.issueLogin).toHaveBeenCalledTimes(1);
    });

    it('CMP-03, US-509 AC1: an existing account without marketingConsent is not looked up for a choice', async () => {
      const { service, consents } = createHarness({ found: customer() });

      await service.googleLogin({ idToken: 'id-token' }, 'storefront');

      expect(consents.lookups).not.toContain('marketing user-1');
      expect(consents.marketingOf('user-1')).toEqual([]);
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
    expect(consents.lookups).toEqual([]);
    expect(issuer.issueLogin).not.toHaveBeenCalled();
  });

  it('an account deleted between the lookup and the lock is the generic error', async () => {
    const { service, issuer } = createHarness({ found: customer(), locked: null });

    await expect(service.googleLogin(withConsent, 'storefront')).rejects.toThrow(INVALID_GOOGLE);
    expect(issuer.issueLogin).not.toHaveBeenCalled();
  });
});
