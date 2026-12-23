import { Injectable } from '@nestjs/common';
import { InvalidInputError } from '#src/common/errors/business-errors.js';
import { isAdministrativeCode } from '#src/modules/fulfillment/models/administrative-unit.model.js';
import { AdministrativeUnitRepository } from '#src/modules/fulfillment/services/contracts/administrative-unit.repository.js';

/** Class công khai của module: phần `checkout` và `user-profile` cần. */
@Injectable()
export class FulfillmentService {
  constructor(private readonly units: AdministrativeUnitRepository) {}

  /**
   * Địa chỉ giao hàng phải là một phường/xã đang hoạt động thuộc đúng tỉnh/thành đang hoạt động (BR-ORD-04). Lỗi có
   * `code` để client báo đúng trường sai (ADR 0025).
   */
  async assertDeliveryArea({ provinceCode, wardCode }: { provinceCode: string; wardCode: string }): Promise<void> {
    const province = isAdministrativeCode(provinceCode) ? await this.units.findProvince(provinceCode) : null;
    if (!province?.isActive) {
      throw new InvalidInputError('Province does not exist or is no longer active', { code: 'invalid_province' });
    }
    const ward = isAdministrativeCode(wardCode) ? await this.units.findWard(wardCode) : null;
    if (!ward?.isActive || ward.provinceCode !== provinceCode) {
      throw new InvalidInputError('Ward does not exist, is no longer active or is not in the province', { code: 'invalid_ward' });
    }
  }
}
