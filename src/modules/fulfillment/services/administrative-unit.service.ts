import { Injectable } from '@nestjs/common';
import { NotFoundError } from '#src/common/errors/business-errors.js';
import { isAdministrativeCode, sortByVietnameseName, type AdministrativeUnit } from '#src/modules/fulfillment/models/administrative-unit.model.js';
import { AdministrativeUnitRepository } from '#src/modules/fulfillment/services/contracts/administrative-unit.repository.js';

/** Danh mục tỉnh/thành và phường/xã để chọn địa chỉ giao hàng (BR-ORD-04): chỉ đơn vị đang hoạt động. */
@Injectable()
export class AdministrativeUnitService {
  constructor(private readonly units: AdministrativeUnitRepository) {}

  async listProvinces(): Promise<AdministrativeUnit[]> {
    return sortByVietnameseName(await this.units.listActiveProvinces());
  }

  async listWards(provinceCode: string): Promise<AdministrativeUnit[]> {
    const province = isAdministrativeCode(provinceCode) ? await this.units.findProvince(provinceCode) : null;
    if (!province?.isActive) throw new NotFoundError('Province not found');
    return sortByVietnameseName(await this.units.listActiveWards(provinceCode));
  }
}
