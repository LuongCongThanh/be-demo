import { describe, expect, it } from 'vitest';
import { ConflictError, NotFoundError } from '#src/common/errors/business-errors.js';
import type { AccountStatus } from '#src/modules/auth/services/auth.service.js';
import { StaffStatusService } from '#src/modules/user-profile/application/staff-status.service.js';
import { staffTestWorld } from '#src/modules/user-profile/application/testing/staff-test-fakes.js';

function setup(status: AccountStatus = 'ACTIVE') {
  const w = staffTestWorld();
  const target = w.staff.add({ status });
  return { ...w, target, service: new StaffStatusService(w.staffAccounts, w.auth, w.audit, w.runner) };
}

describe('StaffStatusService', () => {
  it('BR-AUTH-06, US-1001 AC6: disabling locks the row, goes through auth with the reason and audits in the same transaction', async () => {
    const h = setup();

    const view = await h.service.disable(h.target.id, 'left', 'admin-1');

    expect(view.status).toBe('DISABLED');
    expect(h.staff.lockedIds).toEqual([h.target.id]);
    expect(h.auth.disabled).toEqual([{ accountId: h.target.id, actorId: 'admin-1', reason: 'left' }]);
    expect(h.audit.entries).toEqual([
      {
        actorUserId: 'admin-1',
        action: 'staff.disable',
        entityType: 'user',
        entityId: h.target.id,
        before: { status: 'ACTIVE' },
        after: { status: 'DISABLED' },
        reason: 'left',
      },
    ]);
    expect(h.events).toEqual(['audit', 'commit']);
  });

  it('US-1001 AC6: disabling a pending account expires its invitation', async () => {
    const h = setup('PENDING');
    await h.auth.issueSetPasswordLink(h.target.id, 'INVITATION');

    const view = await h.service.disable(h.target.id, undefined, 'admin-1');

    expect(view.invitation?.status).toBe('EXPIRED');
  });

  it('US-1001 AC6: disabling an already DISABLED account writes no disablement and no audit', async () => {
    const h = setup('DISABLED');

    await h.service.disable(h.target.id, undefined, 'admin-1');

    expect(h.auth.disabled).toEqual([]);
    expect(h.audit.entries).toEqual([]);
  });

  it.each([
    ['with a password', true, 'ACTIVE'],
    ['without a password', false, 'PENDING'],
  ] as const)('US-1001 AC6: enabling a DISABLED account %s makes it %s and audits it; nothing is mailed', async (_label, hasPassword, expected) => {
    const h = setup('DISABLED');
    if (hasPassword) h.auth.withPassword.add(h.target.id);

    const view = await h.service.enable(h.target.id, 'admin-1');

    expect(view.status).toBe(expected);
    expect(h.audit.entries).toEqual([
      expect.objectContaining({ action: 'staff.enable', before: { status: 'DISABLED' }, after: { status: expected } }),
    ]);
    expect(h.auth.delivered).toEqual([]);
  });

  it.each(['ACTIVE', 'PENDING'] as const)('US-1001 AC6: enabling a %s account changes nothing', async (status) => {
    const h = setup(status);

    const view = await h.service.enable(h.target.id, 'admin-1');

    expect(view.status).toBe(status);
    expect(h.audit.entries).toEqual([]);
  });

  it('US-1001: disabling an id that is not a Staff account is 404', async () => {
    const h = setup();
    await expect(h.service.disable('admin-1', undefined, 'admin-1')).rejects.toBeInstanceOf(NotFoundError);
    expect(h.auth.disabled).toEqual([]);
  });
});
