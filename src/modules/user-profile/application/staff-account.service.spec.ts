import { beforeEach, describe, expect, it, vi } from 'vitest';
import { NotFoundError } from '#src/common/errors/business-errors.js';
import { AuditLog } from '#src/infrastructure/audit/audit-log.port.js';
import { TransactionRunner } from '#src/infrastructure/database/transaction-runner.port.js';
import { AuthService } from '#src/modules/auth/application/auth.service.js';
import { StaffAccountService } from '#src/modules/user-profile/application/staff-account.service.js';
import { StaffAccountRepository } from '#src/modules/user-profile/application/ports/staff-account.repository.js';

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
  const accounts = { findStaffPage: vi.fn(), findStaff: vi.fn(), updateName: vi.fn() };
  const auth = { createStaffAccount: vi.fn(), changeStatus: vi.fn() };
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

  it('createStaff creates the account through auth and returns the Staff account', async () => {
    h.auth.createStaffAccount.mockResolvedValue('s1');
    h.accounts.findStaff.mockResolvedValue(staff());

    const result = await h.service.createStaff({ email: 's@x.local', name: 'Nhan Vien', password: 'Abcde@123456789' }, 'admin-1');

    expect(h.auth.createStaffAccount).toHaveBeenCalledWith({ email: 's@x.local', fullName: 'Nhan Vien', password: 'Abcde@123456789' }, 'admin-1');
    expect(h.accounts.findStaff).toHaveBeenCalledWith('s1');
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
    it('disabling locks the row, changes the status through auth and audits once', async () => {
      h.accounts.findStaff.mockResolvedValueOnce(staff()).mockResolvedValueOnce(staff({ status: 'DISABLED' }));

      const result = await h.service.disableStaff('s1', 'admin-1');

      expect(result.status).toBe('DISABLED');
      expect(h.accounts.findStaff).toHaveBeenNthCalledWith(1, 's1', { lockForUpdate: true });
      expect(h.auth.changeStatus).toHaveBeenCalledWith('s1', 'DISABLED');
      expect(h.audit.record).toHaveBeenCalledWith(
        expect.objectContaining({
          action: 'staff.disable',
          before: { status: 'ACTIVE' },
          after: { status: 'DISABLED' },
        }),
      );
    });

    it('disabling an already DISABLED staff changes nothing', async () => {
      h.accounts.findStaff.mockResolvedValue(staff({ status: 'DISABLED' }));

      await h.service.disableStaff('s1', 'admin-1');

      expect(h.auth.changeStatus).not.toHaveBeenCalled();
      expect(h.audit.record).not.toHaveBeenCalled();
    });

    it('enabling restores ACTIVE through auth', async () => {
      h.accounts.findStaff.mockResolvedValueOnce(staff({ status: 'DISABLED' })).mockResolvedValueOnce(staff());

      await h.service.enableStaff('s1', 'admin-1');

      expect(h.auth.changeStatus).toHaveBeenCalledWith('s1', 'ACTIVE');
      expect(h.audit.record).toHaveBeenCalledWith(expect.objectContaining({ action: 'staff.enable' }));
    });
  });
});
