import { beforeEach, describe, expect, it, vi } from 'vitest';
import { NotFoundError } from '#src/common/errors/business-errors.js';
import { AuditLog } from '#src/infrastructure/audit/audit-log.port.js';
import { TransactionRunner } from '#src/infrastructure/database/transaction-runner.port.js';
import { AuthService } from '#src/modules/auth/services/auth.service.js';
import { StaffAccountService } from '#src/modules/user-profile/application/staff-account.service.js';
import { StaffAccountRepository } from '#src/modules/user-profile/application/ports/staff-account.repository.js';

const staff = (over: Record<string, unknown> = {}) => ({
  id: 's1',
  email: 's@x.local',
  fullName: 'Nhan Vien',
  status: 'ACTIVE',
  createdAt: new Date(0),
  updatedAt: new Date(0),
  ...over,
});

function setup() {
  const accounts = { findStaffPage: vi.fn(), findStaff: vi.fn().mockResolvedValue(staff()), updateName: vi.fn() };
  const auth = {
    changeStaffEmail: vi.fn().mockResolvedValue('PENDING'),
    issueSetPasswordLink: vi.fn().mockResolvedValue('https://cms/set-password?token=t'),
    deliverInvitation: vi.fn(),
    invitationsOf: vi.fn().mockResolvedValue(new Map()),
  };
  const audit = { record: vi.fn() };
  const transactionRunner = { run: vi.fn((work: () => Promise<unknown>) => work()) };
  const service = new StaffAccountService(
    accounts as unknown as StaffAccountRepository,
    auth as unknown as AuthService,
    audit as unknown as AuditLog,
    transactionRunner as unknown as TransactionRunner,
  );
  return { service, accounts, auth, audit };
}

describe('StaffAccountService', () => {
  let h: ReturnType<typeof setup>;
  beforeEach(() => {
    h = setup();
  });

  it('US-1001: lists Staff with the latest invitation of each, null when never invited', async () => {
    const expiresAt = new Date(1);
    h.accounts.findStaffPage.mockResolvedValue({ data: [staff(), staff({ id: 's2' })], meta: { page: 2, limit: 10, total: 21, totalPages: 3 } });
    h.auth.invitationsOf.mockResolvedValue(new Map([['s2', { status: 'PENDING', expiresAt }]]));

    const result = await h.service.findAllStaff(2, 10);

    expect(h.auth.invitationsOf).toHaveBeenCalledWith(['s1', 's2']);
    expect(result.data.map((row) => row.invitation)).toEqual([null, { status: 'PENDING', expiresAt }]);
    expect(result.meta).toEqual({ page: 2, limit: 10, total: 21, totalPages: 3 });
  });

  it('US-1001: returns 404 for an id that is not a Staff account', async () => {
    h.accounts.findStaff.mockResolvedValue(null);
    await expect(h.service.findOneStaff('admin-1')).rejects.toBeInstanceOf(NotFoundError);
  });

  it('US-1001: renaming audits only the changed name and sends no invitation', async () => {
    await h.service.updateStaff('s1', { fullName: 'Ten Moi' }, 'admin-1');

    expect(h.accounts.updateName).toHaveBeenCalledWith('s1', 'Ten Moi');
    expect(h.auth.changeStaffEmail).not.toHaveBeenCalled();
    expect(h.audit.record).toHaveBeenCalledWith({
      actorUserId: 'admin-1',
      action: 'staff.update',
      entityType: 'user',
      entityId: 's1',
      before: { fullName: 'Nhan Vien' },
      after: { fullName: 'Ten Moi' },
    });
    expect(h.auth.deliverInvitation).not.toHaveBeenCalled();
  });

  it('US-1001 AC5: changing the email issues a new invitation in the transaction and mails it to the new email after commit', async () => {
    const order: string[] = [];
    h.audit.record.mockImplementation(async () => void order.push('audit'));
    h.auth.deliverInvitation.mockImplementation(async () => void order.push('mail'));

    await h.service.updateStaff('s1', { email: 'new@x.local' }, 'admin-1');

    expect(h.accounts.findStaff).toHaveBeenCalledWith('s1', { lockForUpdate: true });
    expect(h.auth.changeStaffEmail).toHaveBeenCalledWith('s1', 'new@x.local');
    expect(h.auth.issueSetPasswordLink).toHaveBeenCalledWith('s1', 'INVITATION');
    expect(h.audit.record).toHaveBeenCalledWith(
      expect.objectContaining({ before: { email: 's@x.local', status: 'ACTIVE' }, after: { email: 'new@x.local', status: 'PENDING' } }),
    );
    expect(h.auth.deliverInvitation).toHaveBeenCalledWith('new@x.local', 'https://cms/set-password?token=t');
    expect(order).toEqual(['audit', 'mail']);
  });

  it('US-1001 AC5: changing the email of a DISABLED account sends no invitation', async () => {
    h.auth.changeStaffEmail.mockResolvedValue('DISABLED');
    await h.service.updateStaff('s1', { email: 'new@x.local' }, 'admin-1');
    expect(h.auth.issueSetPasswordLink).not.toHaveBeenCalled();
    expect(h.auth.deliverInvitation).not.toHaveBeenCalled();
  });

  it('US-1001 AC5: writes nothing when neither the name nor the email changes', async () => {
    await h.service.updateStaff('s1', { fullName: 'Nhan Vien', email: 's@x.local' }, 'admin-1');
    expect(h.accounts.updateName).not.toHaveBeenCalled();
    expect(h.auth.changeStaffEmail).not.toHaveBeenCalled();
    expect(h.audit.record).not.toHaveBeenCalled();
  });

  it('US-1001 AC5: does not mail the invitation when the audit write fails (the transaction rolls back)', async () => {
    h.audit.record.mockRejectedValue(new Error('audit down'));
    await expect(h.service.updateStaff('s1', { email: 'new@x.local' }, 'admin-1')).rejects.toThrow('audit down');
    expect(h.auth.deliverInvitation).not.toHaveBeenCalled();
  });
});
