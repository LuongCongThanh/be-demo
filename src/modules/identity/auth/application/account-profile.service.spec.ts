import { AccountProfileService } from '#src/modules/identity/auth/application/account-profile.service.js';

function createHarness() {
  const accounts = {
    getById: vi.fn(),
    clearDefaultAddress: vi.fn(),
    createAddress: vi.fn(),
  };
  const transactionRunner = { run: vi.fn((work: () => Promise<unknown>) => work()) };

  const service = new AccountProfileService(accounts as never, transactionRunner as never);

  return { service, accounts, transactionRunner };
}

describe('AccountProfileService.getMe', () => {
  it('maps the user to the allow-list DTO, without passwordHash', async () => {
    const { service, accounts } = createHarness();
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

  describe('AccountProfileService.addresses', () => {
    it('creates a default address and clears existing defaults in one transaction', async () => {
      const { service, accounts, transactionRunner } = createHarness();
      accounts.createAddress.mockResolvedValue({ id: 'address-1', isDefault: true });

      const result = await service.createAddress('user-1', {
        fullName: 'Nguyen Van A',
        phone: '0912345678',
        provinceCode: '79',
        provinceName: 'TP Ho Chi Minh',
        wardCode: '767',
        wardName: 'Phuong X',
        addressLine: '12 Nguyen Trai',
        isDefault: true,
      });

      expect(transactionRunner.run).toHaveBeenCalledTimes(1);
      expect(accounts.clearDefaultAddress).toHaveBeenCalledWith('user-1');
      expect(accounts.createAddress).toHaveBeenCalled();
      expect(accounts.clearDefaultAddress.mock.invocationCallOrder[0]).toBeLessThan(
        accounts.createAddress.mock.invocationCallOrder[0],
      );
      expect(result).toMatchObject({ id: 'address-1', isDefault: true });
    });
  });
});
