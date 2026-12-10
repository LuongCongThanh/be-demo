import { describe, expect, it } from 'vitest';
import { ConflictError, NotFoundError } from '#src/common/errors/business-errors.js';
import { staffTestWorld } from '#src/modules/user-profile/application/testing/staff-test-fakes.js';

describe('StaffAccountService', () => {
  it('US-1001 AC3: lists Staff with the latest invitation of each, null when never invited', async () => {
    const w = staffTestWorld();
    const legacy = w.staff.add();
    const invitedId = await w.auth.createInvitedStaff('new@x.local');
    await w.auth.issueSetPasswordLink(invitedId, 'INVITATION');

    const result = await w.staffAccounts.findAllStaff(1, 10);

    expect(result.data.map((row) => [row.id, row.invitation?.status ?? null])).toEqual([
      [legacy.id, null],
      [invitedId, 'PENDING'],
    ]);
    expect(result.meta).toEqual({ page: 1, limit: 10, total: 2, totalPages: 1 });
  });

  it('US-1001: returns 404 for an id that is not a Staff account', async () => {
    const w = staffTestWorld();
    await expect(w.staffAccounts.findOneStaff('admin-1')).rejects.toBeInstanceOf(NotFoundError);
    await expect(w.staffAccounts.updateStaff('admin-1', { fullName: 'X' }, 'admin-1')).rejects.toBeInstanceOf(NotFoundError);
    expect(w.audit.entries).toEqual([]);
  });

  it('US-1001 AC5: renaming audits only the changed name and sends no invitation', async () => {
    const w = staffTestWorld();
    const s = w.staff.add({ fullName: 'Nhan Vien' });

    const view = await w.staffAccounts.updateStaff(s.id, { fullName: 'Ten Moi' }, 'admin-1');

    expect(view.fullName).toBe('Ten Moi');
    expect(w.audit.entries).toEqual([
      {
        actorUserId: 'admin-1',
        action: 'staff.update',
        entityType: 'user',
        entityId: s.id,
        before: { fullName: 'Nhan Vien' },
        after: { fullName: 'Ten Moi' },
      },
    ]);
    expect(w.auth.delivered).toEqual([]);
  });

  it('BR-AUTH-06, US-1001 AC5: changing the email locks the row, issues an invitation in the transaction and mails the new email after commit', async () => {
    const w = staffTestWorld();
    const s = w.staff.add({ email: 'old@x.local' });
    w.auth.withPassword.add(s.id);

    const view = await w.staffAccounts.updateStaff(s.id, { email: 'new@x.local' }, 'admin-1');

    expect(w.staff.lockedIds).toEqual([s.id]);
    expect(view).toMatchObject({ email: 'new@x.local', status: 'PENDING', invitation: { status: 'PENDING' } });
    expect(w.auth.issuedLinks).toEqual([{ accountId: s.id, type: 'INVITATION' }]);
    expect(w.audit.entries[0]).toMatchObject({
      before: { email: 'old@x.local', status: 'ACTIVE' },
      after: { email: 'new@x.local', status: 'PENDING' },
    });
    expect(w.auth.delivered).toEqual([{ email: 'new@x.local', link: 'https://cms/set-password?token=t1' }]);
    expect(w.events).toEqual(['audit', 'commit', 'mail']);
  });

  it('US-1001 AC5: changing the email of a DISABLED account keeps it DISABLED and sends no invitation', async () => {
    const w = staffTestWorld();
    const s = w.staff.add({ status: 'DISABLED' });

    const view = await w.staffAccounts.updateStaff(s.id, { email: 'new@x.local' }, 'admin-1');

    expect(view).toMatchObject({ email: 'new@x.local', status: 'DISABLED' });
    expect(w.auth.issuedLinks).toEqual([]);
    expect(w.auth.delivered).toEqual([]);
  });

  it('US-1001 AC5: an email owned by another account is 409 and writes no audit', async () => {
    const w = staffTestWorld();
    const s = w.staff.add({ email: 'old@x.local' });
    w.auth.otherAccountEmails.add('customer@x.local');

    await expect(w.staffAccounts.updateStaff(s.id, { email: 'customer@x.local' }, 'admin-1')).rejects.toBeInstanceOf(ConflictError);
    expect(w.audit.entries).toEqual([]);
    expect(w.auth.delivered).toEqual([]);
  });

  it('US-1001 AC5: writes nothing when neither the name nor the email changes', async () => {
    const w = staffTestWorld();
    const s = w.staff.add({ email: 'same@x.local', fullName: 'Nhan Vien' });

    await w.staffAccounts.updateStaff(s.id, { fullName: 'Nhan Vien', email: 'same@x.local' }, 'admin-1');

    expect(w.audit.entries).toEqual([]);
    expect(w.auth.issuedLinks).toEqual([]);
  });

  it('US-1001 AC5: does not mail the invitation when the audit write fails (the transaction rolls back)', async () => {
    const w = staffTestWorld();
    const s = w.staff.add();
    w.audit.failNext = true;

    await expect(w.staffAccounts.updateStaff(s.id, { email: 'new@x.local' }, 'admin-1')).rejects.toThrow('audit down');
    expect(w.events).not.toContain('commit');
    expect(w.auth.delivered).toEqual([]);
  });
});
