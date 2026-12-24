import type { AdministrativeUnit, Province, Ward } from '#src/modules/fulfillment/models/administrative-unit.model.js';

/** Persistence Port của `provinces` và `wards`. */
export abstract class AdministrativeUnitRepository {
  abstract listActiveProvinces(): Promise<AdministrativeUnit[]>;
  abstract listActiveWards(provinceCode: string): Promise<AdministrativeUnit[]>;
  abstract findProvince(code: string): Promise<Province | null>;
  abstract findWard(code: string): Promise<Ward | null>;
}
