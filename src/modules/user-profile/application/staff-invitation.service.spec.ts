import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ConflictError } from '#src/common/errors/business-errors.js';
import { StaffInvitationService } from '#src/modules/user-profile/application/staff-invitation.service.js';

function setup() {
  const staffAccounts = {
    lockStaff: vi.fn().mockResolvedValue({ id: 's1', email: 's@x.local', status: 'PENDING' }),
    findOneStaff: vi.fn().mockResolvedValue({ id: 's1' }),
  };
  const auth = {
    createInvitedStaff: vi.fn().mockResolvedValue('s1'),
    issueSetPasswordLink: vi.fn().mockResolvedValue('https://cms/set-password?token=t'),
    deliverInvitation: vi.fn(),
  };
  const audit = { record: vi.fn() };
  const transactionRunner = { run: vi.fn((work: () => Promise<unknown>) => work()) };
  const service = new StaffInvitationService(staffAccounts as never, auth as never, audit as never, transactionRunner as never);
  return { service, staffAccounts, auth, audit };
}

describe('StaffInvitationService', () => {
  let h: ReturnType<typeof setup>;
  beforeEach(() => {
    h = setup();
  });

  it('US-1001 AC1: invites by email: creates a pending account, issues an INVITATION link, audits, then mails', async () => {
    await h.service.invite('s@x.local', 'admin-1');

    expect(h.auth.createInvitedStaff).toHaveBeenCalledWith('s@x.local');
    expect(h.auth.issueSetPasswordLink).toHaveBeenCalledWith('s1', 'INVITATION');
    expect(h.audit.record).toHaveBeenCalledWith({
      actorUserId: 'admin-1',
      action: 'staff.invite',
      entityType: 'user',
      entityId: 's1',
      after: { email: 's@x.local', role: 'STAFF', status: 'PENDING' },
    });
    expect(h.auth.deliverInvitation).toHaveBeenCalledWith('s@x.local', 'https://cms/set-password?token=t');
  });

  it('US-1001 AC1: sends no email when the invitation transaction fails', async () => {
    h.audit.record.mockRejectedValue(new Error('audit down'));
    await expect(h.service.invite('s@x.local', 'admin-1')).rejects.toThrow('audit down');
    expect(h.auth.deliverInvitation).not.toHaveBeenCalled();
  });

  it('US-1001 AC4: resends to a pending account and audits the resend', async () => {
    await h.service.resend('s1', 'admin-1');
    expect(h.auth.issueSetPasswordLink).toHaveBeenCalledWith('s1', 'INVITATION');
    expect(h.audit.record).toHaveBeenCalledWith(expect.objectContaining({ action: 'staff.invitation.resend', entityId: 's1' }));
    expect(h.auth.deliverInvitation).toHaveBeenCalledWith('s@x.local', 'https://cms/set-password?token=t');
  });

  it.each(['ACTIVE', 'DISABLED'])('US-1001 AC4: refuses to resend to a %s account with 409', async (status) => {
    h.staffAccounts.lockStaff.mockResolvedValue({ id: 's1', email: 's@x.local', status });
    await expect(h.service.resend('s1', 'admin-1')).rejects.toBeInstanceOf(ConflictError);
    expect(h.auth.issueSetPasswordLink).not.toHaveBeenCalled();
  });
});
