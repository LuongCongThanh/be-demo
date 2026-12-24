import type { AdministrativeUnit, Province, Ward } from '#src/modules/fulfillment/models/administrative-unit.model.js';
import { AdministrativeUnitRepository } from '#src/modules/fulfillment/services/contracts/administrative-unit.repository.js';

/** Fake của Persistence Port: giữ danh mục trong bộ nhớ, trả theo thứ tự thêm vào. */
export class InMemoryAdministrativeUnitRepository extends AdministrativeUnitRepository {
  constructor(
    private readonly provinces: Province[],
    private readonly wards: Ward[],
  ) {
    super();
  }

  listActiveProvinces(): Promise<AdministrativeUnit[]> {
    return Promise.resolve(this.provinces.filter(({ isActive }) => isActive).map(toUnit));
  }

  listActiveWards(provinceCode: string): Promise<AdministrativeUnit[]> {
    return Promise.resolve(this.wards.filter((ward) => ward.isActive && ward.provinceCode === provinceCode).map(toUnit));
  }

  findProvince(code: string): Promise<Province | null> {
    return Promise.resolve(this.provinces.find((province) => province.code === code) ?? null);
  }

  findWard(code: string): Promise<Ward | null> {
    return Promise.resolve(this.wards.find((ward) => ward.code === code) ?? null);
  }
}

function toUnit({ code, name }: AdministrativeUnit): AdministrativeUnit {
  return { code, name };
}
