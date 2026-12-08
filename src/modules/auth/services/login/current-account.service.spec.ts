import { CurrentAccountService } from '#src/modules/auth/services/login/current-account.service.js';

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

    const result = await service.getMe('user-1', { roles: [], permissions: [] });

    expect(accounts.getById).toHaveBeenCalledWith('user-1');
    expect(result).toEqual({
      id: 'user-1',
      email: 'user@example.com',
      fullName: 'Nguyen Van A',
      role: 'CUSTOMER',
      emailVerified: true,
      roles: [],
      permissions: [],
    });
  });
});
