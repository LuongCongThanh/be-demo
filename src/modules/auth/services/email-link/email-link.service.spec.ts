import { describe, expect, it, vi } from 'vitest';
import { FakeClock } from '#src/infrastructure/clock/testing/fake-clock.js';
import { NotFoundError } from '#src/common/errors/business-errors.js';
import { EmailLinkService } from '#src/modules/auth/services/email-link/email-link.service.js';

const NOW = new Date('2026-12-23T08:00:00.000Z');

function setup(role: string | null, env: Record<string, string> = {}, status = 'ACTIVE') {
  const accounts = { findById: vi.fn().mockResolvedValue(role ? { id: 'u1', email: 'u1@x.local', role, status } : null) };
  const emailTokens = { replace: vi.fn() };
  const tokenService = { generateOpaqueToken: vi.fn().mockReturnValue({ rawToken: 'raw', tokenHash: 'hash' }) };
  const transactionRunner = { run: vi.fn(<T>(work: () => Promise<T>) => work()) };
  const config = { get: vi.fn((key: string, fallback: string) => env[key] ?? fallback) };
  const service = new EmailLinkService(
    accounts as never,
    emailTokens as never,
    tokenService as never,
    transactionRunner as never,
    config as never,
    new FakeClock(NOW),
  );
  return { service, accounts, emailTokens };
}

describe('EmailLinkService.issueSetPasswordLink', () => {
  it('BR-AUTH-04: locks the account, replaces the same-type link with a 1-hour reset token and links to the Storefront for a Customer', async () => {
    const h = setup('CUSTOMER', { FRONTEND_URL: 'https://shop.test/' });

    await expect(h.service.issueSetPasswordLink('u1', 'PASSWORD_RESET')).resolves.toBe('https://shop.test/set-password?token=raw');

    expect(h.accounts.findById).toHaveBeenCalledWith('u1', { lockForUpdate: true });
    const [userId, type, tokenHash, expiresAt] = h.emailTokens.replace.mock.calls[0];
    expect([userId, type, tokenHash]).toEqual(['u1', 'PASSWORD_RESET', 'hash']);
    expect((expiresAt as Date).toISOString()).toBe('2026-12-23T09:00:00.000Z');
  });

  it('BR-AUTH-02: gives an activation link 24 hours from the clock time', async () => {
    const h = setup('CUSTOMER', {}, 'PENDING');

    await h.service.issueSetPasswordLink('u1', 'ACTIVATION');

    const expiresAt = h.emailTokens.replace.mock.calls[0][3] as Date;
    expect(expiresAt.toISOString()).toBe('2026-12-24T08:00:00.000Z');
  });

  it.each(['STAFF', 'ADMIN'])('links a %s account to the CMS', async (role) => {
    const h = setup(role, { CMS_URL: 'https://cms.test' });

    await expect(h.service.issueSetPasswordLink('u1', 'PASSWORD_RESET')).resolves.toBe('https://cms.test/set-password?token=raw');
  });

  it('throws NotFoundError and stores nothing when the account does not exist', async () => {
    const h = setup(null);

    await expect(h.service.issueSetPasswordLink('u1', 'PASSWORD_RESET')).rejects.toBeInstanceOf(NotFoundError);
    expect(h.emailTokens.replace).not.toHaveBeenCalled();
  });

  it.each([
    ['PASSWORD_RESET', 'CUSTOMER', 'DISABLED'],
    ['PASSWORD_RESET', 'STAFF', 'PENDING'],
    ['ACTIVATION', 'CUSTOMER', 'ACTIVE'],
    ['INVITATION', 'STAFF', 'DISABLED'],
  ] as const)(
    'BR-AUTH-06: re-checks a %s link against the locked %s %s account and issues nothing (a disable or email change won the lock)',
    async (type, role, status) => {
      const h = setup(role, {}, status);

      await expect(h.service.tryIssueSetPasswordLink('u1', type, 'u1@x.local')).resolves.toBeNull();
      await expect(h.service.issueSetPasswordLink('u1', type)).rejects.toThrow('cannot receive');
      expect(h.emailTokens.replace).not.toHaveBeenCalled();
    },
  );

  it('BR-AUTH-06: issues nothing when the email changed after the caller read it, so no link is mailed to the old address', async () => {
    const h = setup('STAFF');

    await expect(h.service.tryIssueSetPasswordLink('u1', 'PASSWORD_RESET', 'old@x.local')).resolves.toBeNull();
    expect(h.emailTokens.replace).not.toHaveBeenCalled();
  });

  it('issues the link when the locked account still has the email the caller read', async () => {
    const h = setup('STAFF', { CMS_URL: 'https://cms.test' });

    await expect(h.service.tryIssueSetPasswordLink('u1', 'PASSWORD_RESET', 'u1@x.local')).resolves.toBe('https://cms.test/set-password?token=raw');
  });
});
