import { describe, expect, it } from 'vitest';
import { InvalidInputError } from '#src/common/errors/business-errors.js';
import { FulfillmentService } from '#src/modules/fulfillment/services/fulfillment.service.js';
import { InMemoryAdministrativeUnitRepository } from '#src/modules/fulfillment/testing/in-memory-administrative-unit.repository.js';

const service = new FulfillmentService(
  new InMemoryAdministrativeUnitRepository(
    [
      { code: '79', name: 'Thành phố Hồ Chí Minh', isActive: true },
      { code: '01', name: 'Thành phố Hà Nội', isActive: true },
      { code: '10', name: 'Tỉnh Đã Bỏ', isActive: false },
    ],
    [
      { code: '26740', provinceCode: '79', name: 'Phường Sài Gòn', isActive: true },
      { code: '26734', provinceCode: '79', name: 'Phường Đã Bỏ', isActive: false },
      { code: '00004', provinceCode: '01', name: 'Phường Ba Đình', isActive: true },
      { code: '10001', provinceCode: '10', name: 'Xã Còn Lại', isActive: true },
    ],
  ),
);

describe('FulfillmentService.assertDeliveryArea', () => {
  it('BR-ORD-04: accepts an active ward of its active province', async () => {
    await expect(service.assertDeliveryArea({ provinceCode: '79', wardCode: '26740' })).resolves.toBeUndefined();
  });

  it.each([
    ['an unknown province', '99', '26740', 'invalid_province'],
    ['an inactive province, even with its own ward', '10', '10001', 'invalid_province'],
    ['a malformed province', '79\0', '26740', 'invalid_province'],
    ['an unknown ward', '79', '99999', 'invalid_ward'],
    ['an inactive ward', '79', '26734', 'invalid_ward'],
    ['a ward of another province', '79', '00004', 'invalid_ward'],
    ['a malformed ward', '79', '26740 ', 'invalid_ward'],
  ])('BR-ORD-04: rejects %s', async (_case, provinceCode, wardCode, code) => {
    const error = await service.assertDeliveryArea({ provinceCode, wardCode }).catch((reason: unknown) => reason);
    expect(error).toBeInstanceOf(InvalidInputError);
    expect(error).toMatchObject({ code });
  });
});
