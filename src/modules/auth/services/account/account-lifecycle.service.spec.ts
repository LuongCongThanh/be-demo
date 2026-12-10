import { describe, expect, it, vi } from 'vitest';
import { ConflictError } from '#src/common/errors/business-errors.js';
import { AccountLifecycleService } from '#src/modules/auth/services/account/account-lifecycle.service.js';

function setup(account: Record<string, unknown> = {}) {
  const accounts = {
    findByEmail: vi.fn().mockResolvedValue(null),
    getById: vi.fn().mockResolvedValue({ id: 's1', status: 'ACTIVE', passwordHash: 'h', googleSubject: null, ...account }),
    findSessionState: vi.fn().mockResolvedValue({ sessionVersion: 0, role: 'STAFF', status: 'ACTIVE' }),
    createInvitedStaff: vi.fn().mockResolvedValue('s1'),
    changeEmail: vi.fn(),
    updateStatus: vi.fn(),
  };
  const disablements = { record: vi.fn() };
  const refreshTokens = { revokeRefreshTokensOf: vi.fn() };
  const emailTokens = { revokeAllUsable: vi.fn(), findLatestOfType: vi.fn().mockResolvedValue([]) };
  const mailer = { sendStaffInvitation: vi.fn() };
  const transactionRunner = { run: vi.fn((work: () => Promise<unknown>) => work()) };
  const service = new AccountLifecycleService(
    accounts as never,
    disablements as never,
    refreshTokens as never,
    emailTokens as never,
    mailer as never,
    transactionRunner as never,
  );
  return { service, accounts, disablements, refreshTokens, emailTokens, mailer };
}

describe('AccountLifecycleService', () => {
  it('US-1001 AC1: creates an invited Staff account', async () => {
    const h = setup();
    await expect(h.service.createInvitedStaff('s@x.local')).resolves.toBe('s1');
    expect(h.accounts.createInvitedStaff).toHaveBeenCalledWith('s@x.local');
  });

  it('US-1001 AC1: refuses an email that already belongs to any account with 409', async () => {
    const h = setup();
    h.accounts.findByEmail.mockResolvedValue({ id: 'customer-1', role: 'CUSTOMER' });
    await expect(h.service.createInvitedStaff('s@x.local')).rejects.toBeInstanceOf(ConflictError);
    expect(h.accounts.createInvitedStaff).not.toHaveBeenCalled();
  });

  it('US-1001 AC5: changing the email moves the account to PENDING and ends every session and link', async () => {
    const h = setup();
    await expect(h.service.changeStaffEmail('s1', 'new@x.local')).resolves.toBe('PENDING');
    expect(h.accounts.changeEmail).toHaveBeenCalledWith('s1', 'new@x.local', 'PENDING');
    expect(h.refreshTokens.revokeRefreshTokensOf).toHaveBeenCalledWith(['s1']);
    expect(h.emailTokens.revokeAllUsable).toHaveBeenCalledWith('s1');
  });

  it('US-1001 AC5: changing the email of a DISABLED account keeps it DISABLED', async () => {
    const h = setup({ status: 'DISABLED' });
    await expect(h.service.changeStaffEmail('s1', 'new@x.local')).resolves.toBe('DISABLED');
    expect(h.accounts.changeEmail).toHaveBeenCalledWith('s1', 'new@x.local', 'DISABLED');
  });

  it('US-1001 AC5: refuses an email owned by another account with 409 and changes nothing', async () => {
    const h = setup();
    h.accounts.findByEmail.mockResolvedValue({ id: 'other' });
    await expect(h.service.changeStaffEmail('s1', 'taken@x.local')).rejects.toBeInstanceOf(ConflictError);
    expect(h.accounts.changeEmail).not.toHaveBeenCalled();
  });

  it('BR-AUTH-06: disabling bumps the session version, revokes refresh tokens and email links, and records a disablement', async () => {
    const h = setup();
    await h.service.disableAccount({ accountId: 's1', actorId: 'admin-1', reason: 'left' });
    expect(h.accounts.updateStatus).toHaveBeenCalledWith('s1', 'DISABLED');
    expect(h.refreshTokens.revokeRefreshTokensOf).toHaveBeenCalledWith(['s1']);
    expect(h.emailTokens.revokeAllUsable).toHaveBeenCalledWith('s1');
    expect(h.disablements.record).toHaveBeenCalledWith({ userId: 's1', disabledBy: 'admin-1', reason: 'left' });
  });

  it('US-1001 AC6: refuses to disable the Admin account', async () => {
    const h = setup();
    h.accounts.findSessionState.mockResolvedValue({ sessionVersion: 0, role: 'ADMIN', status: 'ACTIVE' });
    await expect(h.service.disableAccount({ accountId: 'a1', actorId: 'a1' })).rejects.toBeInstanceOf(ConflictError);
    expect(h.accounts.updateStatus).not.toHaveBeenCalled();
    expect(h.disablements.record).not.toHaveBeenCalled();
  });

  it.each([
    ['a password', { passwordHash: 'h' }, 'ACTIVE'],
    ['a Google link (Customer)', { role: 'CUSTOMER', passwordHash: null, googleSubject: 'g' }, 'ACTIVE'],
    ['only a Google link (Staff cannot use it)', { role: 'STAFF', passwordHash: null, googleSubject: 'g' }, 'PENDING'],
    ['no way to sign in', { passwordHash: null, googleSubject: null }, 'PENDING'],
  ])('US-1001 AC6: enabling an account with %s makes it %s', async (_label, account, expected) => {
    const h = setup(account);
    await expect(h.service.enableAccount('s1')).resolves.toBe(expected);
    expect(h.accounts.updateStatus).toHaveBeenCalledWith('s1', expected);
  });

  it('US-1001 AC3: maps the newest invitation token of each account to its invitation view', async () => {
    const h = setup();
    const expiresAt = new Date(Date.now() + 60_000);
    h.emailTokens.findLatestOfType.mockResolvedValue([{ id: 't', userId: 's1', type: 'INVITATION', expiresAt, usedAt: null, revokedAt: null }]);
    const views = await h.service.invitationsOf(['s1', 's2']);
    expect(h.emailTokens.findLatestOfType).toHaveBeenCalledWith(['s1', 's2'], 'INVITATION');
    expect(views.get('s1')).toEqual({ status: 'PENDING', expiresAt });
    expect(views.has('s2')).toBe(false);
  });

  it('US-1001 AC1: logs and swallows a failed invitation email', async () => {
    const h = setup();
    h.mailer.sendStaffInvitation.mockRejectedValue(new Error('smtp down'));
    await expect(h.service.deliverInvitation('s@x.local', 'link')).resolves.toBeUndefined();
  });
});
