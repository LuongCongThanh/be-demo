import { CustomerProfileService } from '#src/modules/user-profile/application/customer-profile.service.js';

function createHarness() {
  const profiles = {
    clearDefaultAddress: vi.fn(),
    createAddress: vi.fn(),
  };
  const transactionRunner = { run: vi.fn((work: () => Promise<unknown>) => work()) };

  const service = new CustomerProfileService(profiles as never, transactionRunner as never);

  return { service, profiles, transactionRunner };
}

describe('CustomerProfileService.addresses', () => {
  it('creates a default address and clears existing defaults in one transaction', async () => {
    const { service, profiles, transactionRunner } = createHarness();
    profiles.createAddress.mockResolvedValue({ id: 'address-1', isDefault: true });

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
    expect(profiles.clearDefaultAddress).toHaveBeenCalledWith('user-1');
    expect(profiles.createAddress).toHaveBeenCalled();
    expect(profiles.clearDefaultAddress.mock.invocationCallOrder[0]).toBeLessThan(profiles.createAddress.mock.invocationCallOrder[0]);
    expect(result).toMatchObject({ id: 'address-1', isDefault: true });
  });
});
