import { describe, expect, it } from 'vitest';
import { NotFoundError } from '#src/common/errors/business-errors.js';
import { AdministrativeUnitService } from '#src/modules/fulfillment/services/administrative-unit.service.js';
import { InMemoryAdministrativeUnitRepository } from '#src/modules/fulfillment/testing/in-memory-administrative-unit.repository.js';

const service = new AdministrativeUnitService(
  new InMemoryAdministrativeUnitRepository(
    [
      { code: '66', name: 'Tỉnh Đắk Lắk', isActive: true },
      { code: '96', name: 'Tỉnh Cà Mau', isActive: true },
      { code: '91', name: 'Tỉnh An Giang', isActive: true },
      { code: '10', name: 'Tỉnh Lào Cai cũ', isActive: false },
    ],
    [
      { code: '3', provinceCode: '66', name: 'Xã Ea Súp', isActive: true },
      { code: '2', provinceCode: '66', name: 'Xã Đắk Liêng', isActive: true },
      { code: '1', provinceCode: '66', name: 'Xã Dang Kang', isActive: true },
      { code: '4', provinceCode: '66', name: 'Xã Đã Bỏ', isActive: false },
      { code: '5', provinceCode: '96', name: 'Xã Đất Mũi', isActive: true },
    ],
  ),
);

describe('AdministrativeUnitService', () => {
  it('BR-ORD-04: lists active provinces in Vietnamese order (Đ after D and C)', async () => {
    expect(await service.listProvinces()).toEqual([
      { code: '91', name: 'Tỉnh An Giang' },
      { code: '96', name: 'Tỉnh Cà Mau' },
      { code: '66', name: 'Tỉnh Đắk Lắk' },
    ]);
  });

  it('BR-ORD-04: lists only the active wards of the province, D before Đ before E', async () => {
    expect((await service.listWards('66')).map(({ name }) => name)).toEqual(['Xã Dang Kang', 'Xã Đắk Liêng', 'Xã Ea Súp']);
  });

  it.each([
    ['unknown', '99'],
    ['inactive', '10'],
    ['malformed', '66\0'],
  ])('BR-ORD-04: the wards of an %s province are not found', async (_case, code) => {
    await expect(service.listWards(code)).rejects.toThrow(new NotFoundError('Province not found'));
  });
});
