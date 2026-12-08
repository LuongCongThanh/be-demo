import { describe, expect, it, vi } from 'vitest';
import { ConflictError } from '#src/common/errors/business-errors.js';
import { AuthService } from '#src/modules/auth/application/auth.service.js';

function setup() {
  const accounts = { findByEmail: vi.fn().mockResolvedValue(null), createStaff: vi.fn(), updateStatus: vi.fn() };
  const tokens = { revokeRefreshTokensOf: vi.fn() };
  const passwords = { hash: vi.fn().mockResolvedValue('hashed') };
  const access = { assertNotAdminHolder: vi.fn() };
  const audit = { record: vi.fn() };
  const transactionRunner = { run: vi.fn((work: () => Promise<unknown>) => work()) };
  const service = new AuthService(
    accounts as never,
    tokens as never,
    passwords as never,
    access as never,
    audit as never,
    transactionRunner as never,
  );
  return { service, accounts, tokens, passwords, access, audit };
}

const input = { email: 's@x.local', fullName: 'Nhan Vien', password: 'Abcde@123456789' };

describe('AuthService.createStaffAccount', () => {
  it('creates a Staff account with a hashed password and audits staff.create', async () => {
    const h = setup();
    h.accounts.createStaff.mockResolvedValue('s1');

    const id = await h.service.createStaffAccount(input, 'admin-1');

    expect(id).toBe('s1');
    expect(h.accounts.createStaff).toHaveBeenCalledWith({
      email: 's@x.local',
      passwordHash: 'hashed',
      fullName: 'Nhan Vien',
    });
    expect(h.audit.record).toHaveBeenCalledWith(
      expect.objectContaining({
        action: 'staff.create',
        actorUserId: 'admin-1',
        entityId: 's1',
        after: { email: 's@x.local', name: 'Nhan Vien', role: 'STAFF' },
      }),
    );
  });

  it('rejects an existing email with 409 before hashing', async () => {
    const h = setup();
    h.accounts.findByEmail.mockResolvedValue({ id: 'other' });

    await expect(h.service.createStaffAccount(input, 'admin-1')).rejects.toThrow(ConflictError);
    expect(h.passwords.hash).not.toHaveBeenCalled();
  });

  it('lets the 409 of a racing duplicate email (raised by the adapter) through without audit', async () => {
    const h = setup();
    h.accounts.createStaff.mockRejectedValue(new ConflictError('Email is already in use'));

    await expect(h.service.createStaffAccount(input, 'admin-1')).rejects.toThrow(ConflictError);
    expect(h.audit.record).not.toHaveBeenCalled();
  });
});

describe('AuthService.changeStatus', () => {
  it('disabling checks the Admin holder, updates the status and revokes refresh tokens', async () => {
    const h = setup();

    await h.service.changeStatus('s1', 'DISABLED');

    expect(h.access.assertNotAdminHolder).toHaveBeenCalledWith('s1');
    expect(h.accounts.updateStatus).toHaveBeenCalledWith('s1', 'DISABLED');
    expect(h.tokens.revokeRefreshTokensOf).toHaveBeenCalledWith(['s1']);
  });

  it('enabling skips the Admin holder check and keeps refresh tokens', async () => {
    const h = setup();

    await h.service.changeStatus('s1', 'ACTIVE');

    expect(h.access.assertNotAdminHolder).not.toHaveBeenCalled();
    expect(h.accounts.updateStatus).toHaveBeenCalledWith('s1', 'ACTIVE');
    expect(h.tokens.revokeRefreshTokensOf).not.toHaveBeenCalled();
  });
});
