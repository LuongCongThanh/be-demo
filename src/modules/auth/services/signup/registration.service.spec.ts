import { describe, expect, it, vi } from 'vitest';
import { ConflictError, InvalidInputError } from '#src/common/errors/business-errors.js';
import { RegistrationService, type RegisterInput } from '#src/modules/auth/services/signup/registration.service.js';
import { GENERIC_RESEND_ACTIVATION_MESSAGE, REGISTER_MESSAGE } from '#src/modules/auth/models/auth-rules.js';
import { InMemoryConsentEvidence } from '#src/modules/auth/testing/in-memory-consent-evidence.js';

const LINK = 'https://shop.local/set-password?token=raw';

function account(overrides: Record<string, unknown> = {}) {
  return { id: 'u1', email: 'a@x.local', fullName: 'A', role: 'CUSTOMER', status: 'PENDING', emailLocale: 'en', ...overrides };
}

function setup(existing: Record<string, unknown> | null = null) {
  const steps: string[] = [];
  const accounts = {
    findByEmail: vi.fn().mockResolvedValue(existing),
    createPendingCustomer: vi.fn().mockImplementation(async () => (steps.push('create'), account({ emailLocale: 'vi' }))),
  };
  const consents = new InMemoryConsentEvidence(steps);
  const emailLinks = {
    issueSetPasswordLink: vi.fn().mockImplementation(async () => (steps.push('link'), LINK)),
    tryIssueSetPasswordLink: vi.fn().mockImplementation(async () => (steps.push('link'), LINK)),
    forgotPasswordUrl: vi.fn((role: string) => `https://${role.toLowerCase()}.local/forgot-password`),
  };
  const mailSender = {
    sendActivationLink: vi.fn().mockImplementation(async () => void steps.push('mail')),
    sendSignupAttempt: vi.fn().mockImplementation(async () => void steps.push('mail')),
  };
  const transactionRunner = { run: vi.fn(async <T>(work: () => Promise<T>) => (steps.push('tx'), work().finally(() => steps.push('commit')))) };
  const service = new RegistrationService(accounts as never, consents, emailLinks as never, mailSender as never, transactionRunner as never);
  return { service, steps, accounts, consents, emailLinks, mailSender };
}

const input: RegisterInput = { email: 'a@x.local', fullName: 'A', consent: true, locale: 'vi' };

describe('RegistrationService.register', () => {
  it.each([['consent=false', { consent: false }]])('rejects %s with consent_required before looking up the email', async (_label, extra) => {
    const h = setup();

    const error = await h.service.register({ ...input, ...extra }).catch((e: unknown) => e);

    expect(error).toBeInstanceOf(InvalidInputError);
    expect(error).toMatchObject({ code: 'consent_required' });
    expect(h.accounts.findByEmail).not.toHaveBeenCalled();
  });

  it('new email: creates the PENDING Customer, SIGNUP consent and activation link in one transaction, mails after commit', async () => {
    const h = setup();

    await expect(h.service.register(input)).resolves.toEqual({ message: REGISTER_MESSAGE });

    expect(h.steps).toEqual(['tx', 'create', 'consent-SIGNUP', 'link', 'commit', 'mail']);
    expect(h.accounts.createPendingCustomer).toHaveBeenCalledWith({ email: 'a@x.local', fullName: 'A', locale: 'vi' });
    expect(h.consents.rows).toEqual([{ accountId: 'u1', purpose: 'DATA_PROCESSING', granted: true, channel: 'SIGNUP' }]);
    expect(h.emailLinks.issueSetPasswordLink).toHaveBeenCalledWith('u1', 'ACTIVATION');
    expect(h.mailSender.sendActivationLink).toHaveBeenCalledWith('a@x.local', LINK, 'vi');
  });

  it.each([true, false])(
    'CMP-03, US-509 AC1: new email with marketingConsent=%s: records one separate SIGNUP marketing choice in the same transaction',
    async (choice) => {
      const h = setup();

      await expect(h.service.register({ ...input, marketingConsent: choice })).resolves.toEqual({ message: REGISTER_MESSAGE });

      expect(h.consents.marketingOf('u1')).toEqual([{ accountId: 'u1', purpose: 'MARKETING_EMAIL', granted: choice, channel: 'SIGNUP' }]);
      expect(h.steps).toEqual(['tx', 'create', 'consent-SIGNUP', `marketing-${choice}-SIGNUP`, 'link', 'commit', 'mail']);
    },
  );

  it('CMP-03, US-509 AC1: new email without marketingConsent: creates the account and records no marketing choice', async () => {
    const h = setup();

    await expect(h.service.register(input)).resolves.toEqual({ message: REGISTER_MESSAGE });

    expect(h.accounts.createPendingCustomer).toHaveBeenCalledTimes(1);
    expect(h.consents.marketingOf('u1')).toEqual([]);
  });

  it.each([
    ['a PENDING Customer', account()],
    ['an ACTIVE Customer', account({ status: 'ACTIVE' })],
  ])('CMP-03, US-509 AC1: existing email (%s) with marketingConsent: records no marketing choice, same response', async (_label, existing) => {
    const h = setup(existing);

    await expect(h.service.register({ ...input, marketingConsent: true })).resolves.toEqual({ message: REGISTER_MESSAGE });

    expect(h.consents.rows).toEqual([]);
  });

  it('existing PENDING Customer: only replaces the link, in the account language, without profile or consent writes', async () => {
    const h = setup(account());

    await expect(h.service.register({ ...input, fullName: 'Other', locale: 'vi' })).resolves.toEqual({ message: REGISTER_MESSAGE });

    expect(h.accounts.createPendingCustomer).not.toHaveBeenCalled();
    expect(h.consents.rows).toEqual([]);
    expect(h.mailSender.sendActivationLink).toHaveBeenCalledWith('a@x.local', LINK, 'en');
  });

  it.each([
    ['an ACTIVE Customer', account({ status: 'ACTIVE' }), 'https://customer.local/forgot-password', 'en'],
    ['a DISABLED Customer', account({ status: 'DISABLED' }), 'https://customer.local/forgot-password', 'en'],
    ['a PENDING Staff account', account({ role: 'STAFF' }), 'https://staff.local/forgot-password', 'vi'],
  ])('%s: changes nothing and sends the signup-attempt mail', async (_label, existing, url, locale) => {
    const h = setup(existing);

    await expect(h.service.register(input)).resolves.toEqual({ message: REGISTER_MESSAGE });

    expect(h.emailLinks.issueSetPasswordLink).not.toHaveBeenCalled();
    expect(h.emailLinks.tryIssueSetPasswordLink).not.toHaveBeenCalled();
    expect(h.consents.rows).toEqual([]);
    expect(h.mailSender.sendSignupAttempt).toHaveBeenCalledWith('a@x.local', url, locale);
  });

  it('concurrent signup that loses the unique race falls back to the existing-account branch with the same response', async () => {
    const h = setup();
    h.accounts.createPendingCustomer.mockRejectedValue(new ConflictError('Email is already in use'));
    h.accounts.findByEmail.mockResolvedValueOnce(null).mockResolvedValueOnce(account());

    await expect(h.service.register(input)).resolves.toEqual({ message: REGISTER_MESSAGE });

    expect(h.consents.rows).toEqual([]);
    expect(h.mailSender.sendActivationLink).toHaveBeenCalledTimes(1);
  });

  it('rethrows errors other than the email conflict', async () => {
    const h = setup();
    h.consents.failNextWrite = new Error('db down');

    await expect(h.service.register(input)).rejects.toThrow('db down');
    expect(h.mailSender.sendActivationLink).not.toHaveBeenCalled();
  });

  it('a mail failure does not fail the request', async () => {
    const h = setup();
    h.mailSender.sendActivationLink.mockRejectedValue(new Error('smtp down'));

    await expect(h.service.register(input)).resolves.toEqual({ message: REGISTER_MESSAGE });
  });
});

describe('RegistrationService.resendActivation', () => {
  it('sends a new activation link to a PENDING Customer', async () => {
    const h = setup(account());

    await expect(h.service.resendActivation('a@x.local')).resolves.toEqual({ message: GENERIC_RESEND_ACTIVATION_MESSAGE });

    expect(h.emailLinks.tryIssueSetPasswordLink).toHaveBeenCalledWith('u1', 'ACTIVATION', 'a@x.local');
    expect(h.mailSender.sendActivationLink).toHaveBeenCalledWith('a@x.local', LINK, 'en');
    expect(h.consents.rows).toEqual([]);
  });

  it.each([
    ['an unknown email', null],
    ['an ACTIVE Customer', account({ status: 'ACTIVE' })],
    ['a PENDING Staff account', account({ role: 'STAFF' })],
  ])('sends nothing for %s, with the same response', async (_label, existing) => {
    const h = setup(existing);

    await expect(h.service.resendActivation('a@x.local')).resolves.toEqual({ message: GENERIC_RESEND_ACTIVATION_MESSAGE });

    expect(h.emailLinks.tryIssueSetPasswordLink).not.toHaveBeenCalled();
    expect(h.mailSender.sendActivationLink).not.toHaveBeenCalled();
  });
});
