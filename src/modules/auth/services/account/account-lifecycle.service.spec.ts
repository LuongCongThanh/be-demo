import { describe, expect, it } from 'vitest';
import { FakeClock } from '#src/infrastructure/clock/testing/fake-clock.js';
import { ConflictError, NotFoundError } from '#src/common/errors/business-errors.js';
import { AccountLifecycleService } from '#src/modules/auth/services/account/account-lifecycle.service.js';
import {
  InMemoryAccounts,
  InMemoryEmailTokens,
  InMemoryRefreshTokens,
  PassThroughTransactionRunner,
  RecordingMailer,
} from '#src/modules/auth/testing/auth-test-fakes.js';
import { InMemoryDisablements } from '#src/modules/auth/testing/in-memory-disablements.js';

function setup() {
  const accounts = new InMemoryAccounts();
  const disablements = new InMemoryDisablements(accounts);
  const refreshTokens = new InMemoryRefreshTokens();
  const emailTokens = new InMemoryEmailTokens();
  const mailer = new RecordingMailer();
  const service = new AccountLifecycleService(
    accounts,
    disablements,
    refreshTokens,
    emailTokens,
    mailer,
    new PassThroughTransactionRunner(),
    new FakeClock(),
  );
  return { service, accounts, disablements, refreshTokens, emailTokens, mailer };
}

describe('AccountLifecycleService', () => {
  it('US-1001 AC1: creates an invited Staff account with no password, name or verified email', async () => {
    const h = setup();

    const id = await h.service.createInvitedStaff('s@x.local');

    expect(h.accounts.rows.get(id)).toMatchObject({
      email: 's@x.local',
      role: 'STAFF',
      status: 'PENDING',
      passwordHash: null,
      fullName: null,
      emailVerifiedAt: null,
    });
  });

  it('US-1001 AC1: refuses an email that already belongs to any account (a Customer here) with 409', async () => {
    const h = setup();
    h.accounts.add({ email: 'taken@x.local', role: 'CUSTOMER' });

    await expect(h.service.createInvitedStaff('TAKEN@x.local')).rejects.toBeInstanceOf(ConflictError);
    expect(h.accounts.rows.size).toBe(1);
  });

  it('BR-AUTH-06, US-1001 AC5: changing the email moves the account to PENDING and ends every session and link', async () => {
    const h = setup();
    const staff = h.accounts.add();
    await h.emailTokens.replace(staff.id, 'PASSWORD_RESET', 'reset', new Date(Date.now() + 60_000));

    await expect(h.service.changeStaffEmail(staff.id, 'new@x.local')).resolves.toBe('PENDING');

    expect(h.accounts.rows.get(staff.id)).toMatchObject({
      email: 'new@x.local',
      status: 'PENDING',
      passwordHash: null,
      emailVerifiedAt: null,
      sessionVersion: 1,
    });
    expect(h.refreshTokens.revokedFor).toEqual([staff.id]);
    expect(h.emailTokens.rows[0].revokedAt).not.toBeNull();
  });

  it('US-1001 AC5: changing the email of a DISABLED account keeps it DISABLED', async () => {
    const h = setup();
    const staff = h.accounts.add({ status: 'DISABLED' });

    await expect(h.service.changeStaffEmail(staff.id, 'new@x.local')).resolves.toBe('DISABLED');
    expect(h.accounts.rows.get(staff.id)).toMatchObject({ email: 'new@x.local', status: 'DISABLED', passwordHash: null });
  });

  it('US-1001 AC5: refuses an email owned by another account with 409 and changes nothing', async () => {
    const h = setup();
    const staff = h.accounts.add({ email: 'old@x.local' });
    h.accounts.add({ email: 'taken@x.local', role: 'CUSTOMER' });

    await expect(h.service.changeStaffEmail(staff.id, 'taken@x.local')).rejects.toBeInstanceOf(ConflictError);
    expect(h.accounts.rows.get(staff.id)).toMatchObject({ email: 'old@x.local', passwordHash: 'hash' });
    expect(h.refreshTokens.revokedFor).toEqual([]);
  });

  it('BR-AUTH-06: disabling bumps the session version, revokes refresh tokens and email links, and records a disablement', async () => {
    const h = setup();
    const staff = h.accounts.add({ status: 'PENDING', passwordHash: null });
    await h.emailTokens.replace(staff.id, 'INVITATION', 'invite', new Date(Date.now() + 60_000));

    await h.service.disableAccount({ accountId: staff.id, actorId: 'admin-1', reason: 'left' });

    expect(h.accounts.rows.get(staff.id)).toMatchObject({ status: 'DISABLED', sessionVersion: 1 });
    expect(h.refreshTokens.revokedFor).toEqual([staff.id]);
    expect(h.emailTokens.rows[0].revokedAt).not.toBeNull();
    expect(h.disablements.rows).toEqual([{ userId: staff.id, disabledBy: 'admin-1', reason: 'left', disabledAt: expect.any(Date) }]);
  });

  it('US-1001 AC6: refuses to disable the Admin account', async () => {
    const h = setup();
    const admin = h.accounts.add({ role: 'ADMIN' });

    await expect(h.service.disableAccount({ accountId: admin.id, actorId: admin.id })).rejects.toBeInstanceOf(ConflictError);
    expect(h.accounts.rows.get(admin.id)?.status).toBe('ACTIVE');
    expect(h.disablements.rows).toEqual([]);
  });

  it.each([
    ['a password', { passwordHash: 'h' }, 'ACTIVE'],
    ['a Google link (Customer)', { role: 'CUSTOMER', passwordHash: null, googleSubject: 'g' }, 'ACTIVE'],
    ['only a Google link (Staff cannot use it)', { role: 'STAFF', passwordHash: null, googleSubject: 'g' }, 'PENDING'],
    ['no way to sign in', { passwordHash: null, googleSubject: null }, 'PENDING'],
  ] as const)('US-1001 AC6: enabling an account with %s makes it %s', async (_label, over, expected) => {
    const h = setup();
    const account = h.accounts.add({ ...over, status: 'DISABLED' });

    await expect(h.service.enableAccount(account.id)).resolves.toBe(expected);
    expect(h.accounts.rows.get(account.id)?.status).toBe(expected);
  });

  it('US-1001 AC3: maps the newest invitation of each account to its view; an account never invited is absent', async () => {
    const h = setup();
    const invited = h.accounts.add({ status: 'PENDING' });
    const legacy = h.accounts.add();
    const expiresAt = new Date(Date.now() + 60_000);
    await h.emailTokens.replace(invited.id, 'INVITATION', 'first', expiresAt);
    await h.emailTokens.replace(invited.id, 'INVITATION', 'second', expiresAt);

    const views = await h.service.invitationsOf([invited.id, legacy.id]);

    expect(views.get(invited.id)).toEqual({ status: 'PENDING', expiresAt });
    expect(views.has(legacy.id)).toBe(false);
  });

  it('US-1001 AC1: delivers the invitation, and logs and swallows a failed send', async () => {
    const h = setup();

    await h.service.deliverInvitation('s@x.local', 'link-1');
    h.mailer.failNext = true;
    await expect(h.service.deliverInvitation('s@x.local', 'link-2')).resolves.toBeUndefined();

    expect(h.mailer.invitations).toEqual([{ to: 's@x.local', link: 'link-1' }]);
  });

  describe('signInMethodsOf', () => {
    it.each([
      [
        { passwordHash: 'hash', googleSubject: null },
        { hasPassword: true, googleLinked: false },
      ],
      [
        { passwordHash: null, googleSubject: 'g-1' },
        { hasPassword: false, googleLinked: true },
      ],
      [
        { passwordHash: 'legacy-hash', googleSubject: 'g-2' },
        { hasPassword: true, googleLinked: true },
      ],
    ])('US-507 AC3: %o reports %o', async (over, expected) => {
      const { service, accounts } = setup();
      const account = accounts.add({ role: 'CUSTOMER', ...over });

      await expect(service.signInMethodsOf(account.id)).resolves.toEqual(expected);
    });

    it('US-507 AC3: an unknown account is 404', async () => {
      const { service } = setup();

      await expect(service.signInMethodsOf('missing')).rejects.toBeInstanceOf(NotFoundError);
    });
  });

  it('TC-CUST-104 (AC03): lastDisablementOf returns the newest disablement with who and why, null when never disabled', async () => {
    const h = setup();
    const admin = h.accounts.add({ role: 'ADMIN', email: 'admin@x.local' });
    const customer = h.accounts.add({ role: 'CUSTOMER' });
    await expect(h.service.lastDisablementOf(customer.id)).resolves.toBeNull();

    await h.service.disableAccount({ accountId: customer.id, actorId: admin.id, reason: 'first' });
    await h.service.enableAccount(customer.id);
    await h.service.disableAccount({ accountId: customer.id, actorId: admin.id, reason: 'second' });
    await h.service.enableAccount(customer.id);

    await expect(h.service.lastDisablementOf(customer.id)).resolves.toMatchObject({
      reason: 'second',
      disabledBy: { id: admin.id, email: 'admin@x.local' },
    });
  });
});
