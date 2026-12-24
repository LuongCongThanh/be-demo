import { InvalidInputError } from '#src/common/errors/business-errors.js';
import { CustomerProfileService } from '#src/modules/user-profile/services/customer-profile.service.js';

function createHarness() {
  const profiles = {
    clearDefaultAddress: vi.fn(),
    createAddress: vi.fn(),
    findAddress: vi.fn(),
    updateAddress: vi.fn(),
  };
  const transactionRunner = { run: vi.fn((work: () => Promise<unknown>) => work()) };
  const fulfillment = { assertDeliveryArea: vi.fn() };

  const service = new CustomerProfileService(profiles as never, fulfillment as never, transactionRunner as never);

  return { service, profiles, transactionRunner, fulfillment };
}

const address = {
  fullName: 'Nguyen Van A',
  phone: '0912345678',
  provinceCode: '79',
  provinceName: 'TP Ho Chi Minh',
  wardCode: '26740',
  wardName: 'Phuong Sai Gon',
  addressLine: '12 Nguyen Trai',
  isDefault: true,
};

describe('CustomerProfileService.addresses', () => {
  it('creates a default address and clears existing defaults in one transaction', async () => {
    const { service, profiles, transactionRunner } = createHarness();
    profiles.createAddress.mockResolvedValue({ id: 'address-1', isDefault: true });

    const result = await service.createAddress('user-1', address);

    expect(transactionRunner.run).toHaveBeenCalledTimes(1);
    expect(profiles.clearDefaultAddress).toHaveBeenCalledWith('user-1');
    expect(profiles.createAddress).toHaveBeenCalled();
    expect(profiles.clearDefaultAddress.mock.invocationCallOrder[0]).toBeLessThan(profiles.createAddress.mock.invocationCallOrder[0]);
    expect(result).toMatchObject({ id: 'address-1', isDefault: true });
  });

  it('BR-ORD-04: refused delivery codes write nothing, on create and on update', async () => {
    const { service, profiles, fulfillment } = createHarness();
    fulfillment.assertDeliveryArea.mockRejectedValue(new InvalidInputError('Ward is not valid', { code: 'invalid_ward' }));
    profiles.findAddress.mockResolvedValue({ id: 'address-1' });

    await expect(service.createAddress('user-1', address)).rejects.toMatchObject({ code: 'invalid_ward' });
    await expect(service.updateAddress('user-1', 'address-1', address)).rejects.toMatchObject({ code: 'invalid_ward' });

    expect(fulfillment.assertDeliveryArea).toHaveBeenCalledWith(expect.objectContaining({ provinceCode: '79', wardCode: '26740' }));
    expect(profiles.clearDefaultAddress).not.toHaveBeenCalled();
    expect(profiles.createAddress).not.toHaveBeenCalled();
    expect(profiles.updateAddress).not.toHaveBeenCalled();
  });
});
