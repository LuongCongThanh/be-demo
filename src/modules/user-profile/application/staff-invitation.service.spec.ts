import { describe, expect, it } from 'vitest';
import { ConflictError, NotFoundError } from '#src/common/errors/business-errors.js';
import { StaffInvitationService } from '#src/modules/user-profile/application/staff-invitation.service.js';
import { staffTestWorld } from '#src/modules/user-profile/application/testing/staff-test-fakes.js';

function setup() {
  const w = staffTestWorld();
  return { ...w, service: new StaffInvitationService(w.staffAccounts, w.auth, w.audit, w.runner) };
}

describe('StaffInvitationService', () => {
  it('US-1001 AC1: invites by email: creates a pending account, issues an INVITATION link, audits, commits, then mails', async () => {
    const h = setup();

    const view = await h.service.invite('s@x.local', 'admin-1');

    expect(view).toMatchObject({ email: 's@x.local', fullName: null, status: 'PENDING', invitation: { status: 'PENDING' } });
    expect(h.auth.issuedLinks).toEqual([{ accountId: view.id, type: 'INVITATION' }]);
    expect(h.audit.entries).toEqual([
      {
        actorUserId: 'admin-1',
        action: 'staff.invite',
        entityType: 'user',
        entityId: view.id,
        after: { email: 's@x.local', role: 'STAFF', status: 'PENDING' },
      },
    ]);
    expect(h.auth.delivered).toEqual([{ email: 's@x.local', link: 'https://cms/set-password?token=t1' }]);
    expect(h.events).toEqual(['audit', 'commit', 'mail']);
  });

  it('BR-AUTH-01, US-1001 AC1: an email already used by any account is 409 and sends nothing', async () => {
    const h = setup();
    h.auth.otherAccountEmails.add('customer@x.local');

    await expect(h.service.invite('customer@x.local', 'admin-1')).rejects.toBeInstanceOf(ConflictError);
    expect(h.audit.entries).toEqual([]);
    expect(h.auth.delivered).toEqual([]);
  });

  it('US-1001 AC1: sends no email when the invitation transaction fails', async () => {
    const h = setup();
    h.audit.failNext = true;

    await expect(h.service.invite('s@x.local', 'admin-1')).rejects.toThrow('audit down');
    expect(h.events).not.toContain('commit');
    expect(h.auth.delivered).toEqual([]);
  });

  it('BR-AUTH-02, US-1001 AC4: resends to a pending account under the row lock, audits, then mails a new link', async () => {
    const h = setup();
    const invited = await h.service.invite('s@x.local', 'admin-1');

    await h.service.resend(invited.id, 'admin-2');

    expect(h.staff.lockedIds).toEqual([invited.id]);
    expect(h.audit.entries[1]).toEqual({
      actorUserId: 'admin-2',
      action: 'staff.invitation.resend',
      entityType: 'user',
      entityId: invited.id,
      after: { email: 's@x.local' },
    });
    expect(h.auth.delivered.map((m) => m.link)).toEqual(['https://cms/set-password?token=t1', 'https://cms/set-password?token=t2']);
  });

  it.each(['ACTIVE', 'DISABLED'] as const)('US-1001 AC4: refuses to resend to a %s account with 409', async (status) => {
    const h = setup();
    const s = h.staff.add({ status });

    await expect(h.service.resend(s.id, 'admin-1')).rejects.toBeInstanceOf(ConflictError);
    expect(h.auth.issuedLinks).toEqual([]);
    expect(h.audit.entries).toEqual([]);
  });

  it('US-1001 AC4: resending to an id that is not a Staff account is 404', async () => {
    const h = setup();
    await expect(h.service.resend('customer-1', 'admin-1')).rejects.toBeInstanceOf(NotFoundError);
  });
});
