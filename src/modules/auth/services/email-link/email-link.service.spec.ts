import { describe, expect, it, vi } from 'vitest';
import { ConflictError, NotFoundError } from '#src/common/errors/business-errors.js';
import { EmailLinkService } from '#src/modules/auth/services/email-link/email-link.service.js';

function setup(role: string | null, env: Record<string, string> = {}, status = 'ACTIVE') {
  const accounts = { findById: vi.fn().mockResolvedValue(role ? { id: 'u1', role, status } : null) };
  const emailTokens = { replace: vi.fn() };
  const tokenService = { generateOpaqueToken: vi.fn().mockReturnValue({ rawToken: 'raw', tokenHash: 'hash' }) };
  const transactionRunner = { run: vi.fn(<T>(work: () => Promise<T>) => work()) };
  const config = { get: vi.fn((key: string, fallback: string) => env[key] ?? fallback) };
  const service = new EmailLinkService(accounts as never, emailTokens as never, tokenService as never, transactionRunner as never, config as never);
  return { service, accounts, emailTokens };
}

describe('EmailLinkService.issueSetPasswordLink', () => {
  it('locks the account, replaces the same-type link with a 1-hour reset token and links to the Storefront for a Customer', async () => {
    const h = setup('CUSTOMER', { FRONTEND_URL: 'https://shop.test/' });
    const before = Date.now();

    await expect(h.service.issueSetPasswordLink('u1', 'PASSWORD_RESET')).resolves.toBe('https://shop.test/set-password?token=raw');

    expect(h.accounts.findById).toHaveBeenCalledWith('u1', { lockForUpdate: true });
    const [userId, type, tokenHash, expiresAt] = h.emailTokens.replace.mock.calls[0];
    expect([userId, type, tokenHash]).toEqual(['u1', 'PASSWORD_RESET', 'hash']);
    expect((expiresAt as Date).getTime() - before).toBeGreaterThanOrEqual(60 * 60 * 1000);
    expect((expiresAt as Date).getTime() - before).toBeLessThan(61 * 60 * 1000);
  });

  it('gives an activation link 24 hours', async () => {
    const h = setup('CUSTOMER', {}, 'PENDING');
    const before = Date.now();

    await h.service.issueSetPasswordLink('u1', 'ACTIVATION');

    const expiresAt = h.emailTokens.replace.mock.calls[0][3] as Date;
    expect(expiresAt.getTime() - before).toBeGreaterThanOrEqual(24 * 60 * 60 * 1000);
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

      await expect(h.service.issueSetPasswordLinkIfAccepted('u1', type)).resolves.toBeNull();
      await expect(h.service.issueSetPasswordLink('u1', type)).rejects.toBeInstanceOf(ConflictError);
      expect(h.emailTokens.replace).not.toHaveBeenCalled();
    },
  );
});
