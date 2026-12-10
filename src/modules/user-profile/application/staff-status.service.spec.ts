import { beforeEach, describe, expect, it, vi } from 'vitest';
import { StaffStatusService } from '#src/modules/user-profile/application/staff-status.service.js';

function setup(status = 'ACTIVE') {
  const staffAccounts = {
    lockStaff: vi.fn().mockResolvedValue({ id: 's1', email: 's@x.local', status }),
    findOneStaff: vi.fn().mockResolvedValue({ id: 's1' }),
  };
  const auth = { disableAccount: vi.fn(), enableAccount: vi.fn().mockResolvedValue('PENDING') };
  const audit = { record: vi.fn() };
  const transactionRunner = { run: vi.fn((work: () => Promise<unknown>) => work()) };
  const service = new StaffStatusService(staffAccounts as never, auth as never, audit as never, transactionRunner as never);
  return { service, staffAccounts, auth, audit };
}

describe('StaffStatusService', () => {
  let h: ReturnType<typeof setup>;
  beforeEach(() => {
    h = setup();
  });

  it('US-1001 AC6: disabling goes through auth with the reason and audits it in the same transaction', async () => {
    await h.service.disable('s1', 'left', 'admin-1');
    expect(h.auth.disableAccount).toHaveBeenCalledWith({ accountId: 's1', actorId: 'admin-1', reason: 'left' });
    expect(h.audit.record).toHaveBeenCalledWith({
      actorUserId: 'admin-1',
      action: 'staff.disable',
      entityType: 'user',
      entityId: 's1',
      before: { status: 'ACTIVE' },
      after: { status: 'DISABLED' },
      reason: 'left',
    });
  });

  it('US-1001 AC6: disabling an already DISABLED account writes no disablement and no audit', async () => {
    h = setup('DISABLED');
    await h.service.disable('s1', undefined, 'admin-1');
    expect(h.auth.disableAccount).not.toHaveBeenCalled();
    expect(h.audit.record).not.toHaveBeenCalled();
  });

  it('US-1001 AC6: enabling a DISABLED account audits the status auth chose', async () => {
    h = setup('DISABLED');
    await h.service.enable('s1', 'admin-1');
    expect(h.auth.enableAccount).toHaveBeenCalledWith('s1');
    expect(h.audit.record).toHaveBeenCalledWith(
      expect.objectContaining({ action: 'staff.enable', before: { status: 'DISABLED' }, after: { status: 'PENDING' } }),
    );
  });

  it.each(['ACTIVE', 'PENDING'])('enabling a %s account changes nothing', async (status) => {
    h = setup(status);
    await h.service.enable('s1', 'admin-1');
    expect(h.auth.enableAccount).not.toHaveBeenCalled();
    expect(h.audit.record).not.toHaveBeenCalled();
  });
});
