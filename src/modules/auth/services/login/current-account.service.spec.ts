import { CurrentAccountService } from '#src/modules/auth/services/login/current-account.service.js';
import { ADMIN_PERMISSIONS, STAFF_PERMISSIONS } from '#src/security/contracts/role-permissions.js';

describe('CurrentAccountService.getMe', () => {
  it('maps the user to the allow-list DTO, without passwordHash', async () => {
    const accounts = { getById: vi.fn() };
    const service = new CurrentAccountService(accounts as never);
    accounts.getById.mockResolvedValue({
      id: 'user-1',
      email: 'user@example.com',
      fullName: 'Nguyen Van A',
      passwordHash: 'hashed',
      emailVerifiedAt: new Date(),
      role: 'CUSTOMER',
    });

    const result = await service.getMe('user-1');

    expect(accounts.getById).toHaveBeenCalledWith('user-1');
    expect(result).toEqual({
      id: 'user-1',
      email: 'user@example.com',
      fullName: 'Nguyen Van A',
      role: 'CUSTOMER',
      emailVerified: true,
      permissions: [],
    });
  });

  it.each([
    ['ADMIN', [...ADMIN_PERMISSIONS].sort()],
    ['STAFF', [...STAFF_PERMISSIONS].sort()],
  ] as const)('returns the permissions of %s computed from the account type, sorted', async (role, expected) => {
    const accounts = { getById: vi.fn().mockResolvedValue({ id: 'u', email: 'u@x', fullName: 'U', emailVerifiedAt: null, role }) };
    const service = new CurrentAccountService(accounts as never);

    const result = await service.getMe('u');

    expect(result.role).toBe(role);
    expect(result.permissions).toEqual(expected);
    expect(result).not.toHaveProperty('roles');
  });
});
