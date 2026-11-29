import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ConflictError, NotFoundError } from '#src/common/errors/business-errors.js';
import { AuditLog } from '#src/infrastructure/audit/audit-log.port.js';
import { TransactionRunner } from '#src/infrastructure/database/transaction-runner.port.js';
import { AuthService } from '#src/modules/identity/auth/application/auth.service.js';
import { AccessService } from '#src/modules/identity/access/application/access.service.js';
import { InternalAccountService } from '#src/modules/identity/internal-account/application/internal-account.service.js';
import { PasswordHasher } from '#src/modules/identity/internal-account/application/ports/password-hasher.js';
import { StaffAccountRepository } from '#src/modules/identity/internal-account/application/ports/staff-account.repository.js';
import { ACTIVE_ADMIN_EXISTS_MESSAGE } from '#src/modules/identity/internal-account/domain/staff-account-rules.js';

const staff = (over: Record<string, unknown> = {}) => ({
  id: 's1',
  email: 's@x.local',
  fullName: 'Nhan Vien',
  status: 'ACTIVE',
  createdAt: new Date(0),
  updatedAt: new Date(0),
  roles: [{ id: 'r-staff', name: 'Staff', isSystem: true }],
  ...over,
});

function setup() {
  const accounts = {
    emailExists: vi.fn().mockResolvedValue(false),
    lockAdminRole: vi.fn(),
    hasActiveAdmin: vi.fn().mockResolvedValue(false),
    create: vi.fn(),
    findStaffPage: vi.fn(),
    findStaff: vi.fn(),
    updateName: vi.fn(),
    updateStatus: vi.fn(),
  };
  const passwords = { hash: vi.fn().mockResolvedValue('hashed') };
  const audit = { record: vi.fn() };
  const access = { assertNotAdminHolder: vi.fn() };
  const auth = { revokeRefreshTokens: vi.fn() };
  const transactionRunner = { run: vi.fn((work: () => Promise<unknown>) => work()) };
  const service = new InternalAccountService(
    accounts as unknown as StaffAccountRepository,
    passwords as unknown as PasswordHasher,
    audit as unknown as AuditLog,
    access as unknown as AccessService,
    transactionRunner as unknown as TransactionRunner,
    auth as unknown as AuthService,
  );
  return { service, accounts, passwords, audit, access, auth };
}

const input = { email: 'a@x.local', name: 'A', password: 'Abcde@123456789', role: 'ADMIN' as const, actorUserId: null };

describe('InternalAccountService.create', () => {
  it('creates a verified ACTIVE account with a hashed password and audits admin.create', async () => {
    const h = setup();
    h.accounts.create.mockResolvedValue({ id: 'u1', email: 'a@x.local', fullName: 'A', role: 'ADMIN' });

    await h.service.create(input);

    expect(h.accounts.lockAdminRole).toHaveBeenCalled();
    expect(h.accounts.create).toHaveBeenCalledWith({
      email: 'a@x.local',
      passwordHash: 'hashed',
      fullName: 'A',
      role: 'ADMIN',
    });
    expect(h.audit.record).toHaveBeenCalledWith(expect.objectContaining({ action: 'admin.create', actorUserId: null }));
  });

  it('rejects creating a second active Admin before creating', async () => {
    const h = setup();
    h.accounts.hasActiveAdmin.mockResolvedValue(true);

    await expect(h.service.create(input)).rejects.toThrow(ACTIVE_ADMIN_EXISTS_MESSAGE);
    expect(h.passwords.hash).toHaveBeenCalled();
    expect(h.accounts.create).not.toHaveBeenCalled();
  });

  it('audits staff.create for STAFF accounts', async () => {
    const h = setup();
    h.accounts.create.mockResolvedValue({ id: 'u1', email: 'a@x.local', fullName: 'A', role: 'STAFF' });

    await h.service.create({ ...input, role: 'STAFF', actorUserId: 'admin-1' });

    expect(h.accounts.lockAdminRole).not.toHaveBeenCalled();
    expect(h.audit.record).toHaveBeenCalledWith(expect.objectContaining({ action: 'staff.create' }));
  });

  it('rejects an existing email with 409 before hashing', async () => {
    const h = setup();
    h.accounts.emailExists.mockResolvedValue(true);

    await expect(h.service.create(input)).rejects.toThrow(ConflictError);
    expect(h.passwords.hash).not.toHaveBeenCalled();
  });

  it('lets the 409 of a racing duplicate email (raised by the adapter) through', async () => {
    const h = setup();
    h.accounts.create.mockRejectedValue(new ConflictError('Email is already in use'));

    await expect(h.service.create(input)).rejects.toThrow(ConflictError);
    expect(h.audit.record).not.toHaveBeenCalled();
  });
});

describe('InternalAccountService staff management', () => {
  let h: ReturnType<typeof setup>;
  beforeEach(() => {
    h = setup();
  });

  it('create delegates to create with role STAFF and returns the Staff account', async () => {
    h.accounts.create.mockResolvedValue({ id: 's1', email: 's@x.local', fullName: 'Nhan Vien', role: 'STAFF' });
    h.accounts.findStaff.mockResolvedValue(staff());

    const result = await h.service.createStaff(
      { email: 's@x.local', name: 'Nhan Vien', password: 'Abcde@123456789' },
      'admin-1',
    );

    expect(h.accounts.create).toHaveBeenCalledWith(expect.objectContaining({ role: 'STAFF' }));
    expect(h.audit.record).toHaveBeenCalledWith(
      expect.objectContaining({ action: 'staff.create', actorUserId: 'admin-1' }),
    );
    expect(result).toEqual(staff());
  });

  it('findAll only lists STAFF and returns the pagination envelope', async () => {
    const page = { data: [staff()], meta: { page: 2, limit: 10, total: 21, totalPages: 3 } };
    h.accounts.findStaffPage.mockResolvedValue(page);

    const result = await h.service.findAllStaff(2, 10);

    expect(h.accounts.findStaffPage).toHaveBeenCalledWith(2, 10);
    expect(result.meta).toEqual({ page: 2, limit: 10, total: 21, totalPages: 3 });
  });

  describe('rename', () => {
    it('updates the name and records staff.rename with before/after', async () => {
      h.accounts.findStaff.mockResolvedValue(staff());
      h.accounts.updateName.mockResolvedValue(staff({ fullName: 'Ten Moi' }));

      await h.service.renameStaff('s1', 'Ten Moi', 'admin-1');

      expect(h.audit.record).toHaveBeenCalledWith(
        expect.objectContaining({
          action: 'staff.rename',
          before: { name: 'Nhan Vien' },
          after: { name: 'Ten Moi' },
        }),
      );
    });

    it('is a no-op without audit when the name is unchanged', async () => {
      h.accounts.findStaff.mockResolvedValue(staff());

      await h.service.renameStaff('s1', 'Nhan Vien', 'admin-1');

      expect(h.accounts.updateName).not.toHaveBeenCalled();
      expect(h.audit.record).not.toHaveBeenCalled();
    });

    it('throws 404 when the target is not a STAFF account', async () => {
      h.accounts.findStaff.mockResolvedValue(null);
      await expect(h.service.renameStaff('admin-1', 'X', 'admin-1')).rejects.toThrow(NotFoundError);
      expect(h.accounts.findStaff).toHaveBeenCalledWith('admin-1');
    });
  });

  describe('disable / enable', () => {
    it('disabling checks the Admin holder, updates the status and audits once', async () => {
      h.accounts.findStaff.mockResolvedValue(staff());
      h.accounts.updateStatus.mockResolvedValue(staff({ status: 'DISABLED' }));

      const result = await h.service.disableStaff('s1', 'admin-1');

      expect(result.status).toBe('DISABLED');
      expect(h.accounts.findStaff).toHaveBeenCalledWith('s1', { lockForUpdate: true });
      expect(h.access.assertNotAdminHolder).toHaveBeenCalledWith('s1');
      expect(h.accounts.updateStatus).toHaveBeenCalledWith('s1', 'DISABLED');
      expect(h.audit.record).toHaveBeenCalledWith(expect.objectContaining({ action: 'staff.disable' }));
    });

    it('disabling an already DISABLED staff changes nothing', async () => {
      h.accounts.findStaff.mockResolvedValue(staff({ status: 'DISABLED' }));

      await h.service.disableStaff('s1', 'admin-1');

      expect(h.accounts.updateStatus).not.toHaveBeenCalled();
      expect(h.audit.record).not.toHaveBeenCalled();
    });

    it('enabling restores ACTIVE without the Admin holder check', async () => {
      h.accounts.findStaff.mockResolvedValue(staff({ status: 'DISABLED' }));
      h.accounts.updateStatus.mockResolvedValue(staff());

      await h.service.enableStaff('s1', 'admin-1');

      expect(h.accounts.updateStatus).toHaveBeenCalledWith('s1', 'ACTIVE');
      expect(h.access.assertNotAdminHolder).not.toHaveBeenCalled();
      expect(h.audit.record).toHaveBeenCalledWith(expect.objectContaining({ action: 'staff.enable' }));
    });
  });
});
