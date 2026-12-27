import { Injectable, Logger } from '@nestjs/common';
import { InvalidInputError, NotFoundError, UnavailableError } from '#src/common/errors/business-errors.js';
import { isAdministrativeCode } from '#src/modules/fulfillment/models/administrative-unit.model.js';
import type { GhnWardMapping, GhnWardTarget, WardWithMapping } from '#src/modules/fulfillment/models/ghn-ward-mapping.model.js';
import { AdministrativeUnitRepository } from '#src/modules/fulfillment/services/contracts/administrative-unit.repository.js';
import { GhnAccessDeniedError, GhnClient } from '#src/modules/fulfillment/services/contracts/ghn-client.port.js';
import { GhnWardMappingRepository } from '#src/modules/fulfillment/services/contracts/ghn-ward-mapping.repository.js';

/** ID phường GHN Admin chọn cho một phường/xã. */
export interface GhnWardChoice {
  ghnProvinceId: number;
  ghnWardId: number;
}

/** Admin xem và xác nhận ánh xạ phường/xã sang GHN (US-1004). */
@Injectable()
export class GhnWardMappingService {
  private readonly logger = new Logger(GhnWardMappingService.name);

  constructor(
    private readonly units: AdministrativeUnitRepository,
    private readonly mappings: GhnWardMappingRepository,
    private readonly ghn: GhnClient,
  ) {}

  list(unmappedOnly: boolean): Promise<WardWithMapping[]> {
    return this.mappings.listActiveWards(unmappedOnly);
  }

  async get(wardCode: string): Promise<WardWithMapping> {
    const ward = await this.mappings.findWard(wardCode);
    if (!ward) throw new NotFoundError('Ward not found');
    return ward;
  }

  /**
   * Kiểm lựa chọn của Admin với danh mục GHN (gọi ngoài giao dịch) và lấy tên nguyên văn, vì API tạo đơn chỉ nhận tên
   * đúng danh mục.
   */
  async findTarget(wardCode: string, { ghnProvinceId, ghnWardId }: GhnWardChoice): Promise<GhnWardTarget> {
    if (!isAdministrativeCode(wardCode) || !(await this.units.findWard(wardCode))) throw new NotFoundError('Ward not found');
    try {
      const province = (await this.ghn.listProvinces()).find(({ id }) => id === ghnProvinceId);
      const ward = province && (await this.ghn.listWards(ghnProvinceId)).find(({ id }) => id === ghnWardId);
      if (ward) return { ghnProvinceId, ghnProvinceName: province.name, ghnWardId, ghnWardName: ward.name };
    } catch (error) {
      if (!(error instanceof GhnAccessDeniedError)) throw error;
      this.logger.error(`GHN catalogue refused: ${error.message}`);
      throw new UnavailableError('GHN is not configured or refused the request', { cause: error });
    }
    throw new InvalidInputError('GHN has no active ward with these ids', { code: 'invalid_ghn_ward' });
  }

  /** Lưu ánh xạ kèm Admin xác nhận; trả ánh xạ bị thay (`null` khi phường chưa có). */
  async confirm(wardCode: string, target: GhnWardTarget, adminId: string): Promise<GhnWardMapping | null> {
    const [previous] = await this.mappings.findByWardCodes([wardCode]);
    await this.mappings.saveConfirmed(wardCode, target, adminId);
    return previous ?? null;
  }
}
