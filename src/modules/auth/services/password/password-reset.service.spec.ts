import { describe, expect, it, vi } from 'vitest';
import { PasswordResetService } from '#src/modules/auth/services/password/password-reset.service.js';
import { GENERIC_FORGOT_PASSWORD_MESSAGE } from '#src/modules/auth/models/auth-rules.js';

const LINK = 'https://shop.local/set-password?token=raw';

function account(overrides: Record<string, unknown> = {}) {
  return { id: 'u1', email: 'a@x.local', role: 'CUSTOMER', status: 'ACTIVE', emailLocale: 'en', ...overrides };
}

function setup(existing: Record<string, unknown> | null) {
  const accounts = { findByEmail: vi.fn().mockResolvedValue(existing) };
  const emailLinks = { issueSetPasswordLinkIfAccepted: vi.fn().mockResolvedValue(LINK) };
  const mailSender = { sendPasswordResetLink: vi.fn().mockResolvedValue(undefined), sendActivationLink: vi.fn().mockResolvedValue(undefined) };
  const service = new PasswordResetService(accounts as never, emailLinks as never, mailSender as never);
  return { service, emailLinks, mailSender };
}

describe('PasswordResetService.forgotPassword', () => {
  it.each([
    ['an ACTIVE Customer (including Google without a password)', account(), 'en'],
    ['an ACTIVE Staff account, always in Vietnamese', account({ role: 'STAFF' }), 'vi'],
  ])('sends a reset link to %s', async (_label, existing, locale) => {
    const h = setup(existing);

    await expect(h.service.forgotPassword({ email: 'a@x.local' })).resolves.toEqual({ message: GENERIC_FORGOT_PASSWORD_MESSAGE });

    expect(h.emailLinks.issueSetPasswordLinkIfAccepted).toHaveBeenCalledWith('u1', 'PASSWORD_RESET');
    expect(h.mailSender.sendPasswordResetLink).toHaveBeenCalledWith('a@x.local', LINK, locale);
    expect(h.mailSender.sendActivationLink).not.toHaveBeenCalled();
  });

  it('sends an activation link to a PENDING Customer', async () => {
    const h = setup(account({ status: 'PENDING' }));

    await expect(h.service.forgotPassword({ email: 'a@x.local' })).resolves.toEqual({ message: GENERIC_FORGOT_PASSWORD_MESSAGE });

    expect(h.emailLinks.issueSetPasswordLinkIfAccepted).toHaveBeenCalledWith('u1', 'ACTIVATION');
    expect(h.mailSender.sendActivationLink).toHaveBeenCalledWith('a@x.local', LINK, 'en');
  });

  it.each([
    ['an unknown email', null],
    ['a DISABLED account', account({ status: 'DISABLED' })],
    ['a PENDING Staff account', account({ role: 'STAFF', status: 'PENDING' })],
  ])('sends nothing for %s, with the same response', async (_label, existing) => {
    const h = setup(existing);

    await expect(h.service.forgotPassword({ email: 'a@x.local' })).resolves.toEqual({ message: GENERIC_FORGOT_PASSWORD_MESSAGE });

    expect(h.emailLinks.issueSetPasswordLinkIfAccepted).not.toHaveBeenCalled();
    expect(h.mailSender.sendPasswordResetLink).not.toHaveBeenCalled();
    expect(h.mailSender.sendActivationLink).not.toHaveBeenCalled();
  });

  it('BR-AUTH-06: sends nothing when a disable or email change wins the lock before the link is issued', async () => {
    const h = setup(account());
    h.emailLinks.issueSetPasswordLinkIfAccepted.mockResolvedValue(null);

    await expect(h.service.forgotPassword({ email: 'a@x.local' })).resolves.toEqual({ message: GENERIC_FORGOT_PASSWORD_MESSAGE });

    expect(h.mailSender.sendPasswordResetLink).not.toHaveBeenCalled();
  });

  it('a mail failure does not fail the request', async () => {
    const h = setup(account());
    h.mailSender.sendPasswordResetLink.mockRejectedValue(new Error('smtp down'));

    await expect(h.service.forgotPassword({ email: 'a@x.local' })).resolves.toEqual({ message: GENERIC_FORGOT_PASSWORD_MESSAGE });
  });
});
