import { Injectable, Logger } from '@nestjs/common';
import { UnavailableError } from '#src/common/errors/business-errors.js';
import { ghnServiceTypeFor } from '#src/modules/fulfillment/models/shipment.model.js';
import type { ShippingFee, ShippingFeeRequest } from '#src/modules/fulfillment/models/shipping-fee.model.js';
import { GhnClient, type GhnFeeResult } from '#src/modules/fulfillment/services/contracts/ghn-client.port.js';
import { GhnWardMappingRepository } from '#src/modules/fulfillment/services/contracts/ghn-ward-mapping.repository.js';

/** Phí ship thời gian thực của GHN; không có phí của GHN thì dùng Phí ship dự phòng để Người mua vẫn đặt được hàng (BR-SHP-01, 02). */
@Injectable()
export class ShippingFeeService {
  private readonly logger = new Logger(ShippingFeeService.name);

  constructor(
    private readonly wardMappings: GhnWardMappingRepository,
    private readonly ghn: GhnClient,
  ) {}

  async quote(request: ShippingFeeRequest): Promise<ShippingFee> {
    const result = await this.askGhn(request);
    if (result.ok) return { fee: result.fee, isFallback: false };
    this.logger.warn(`shipping_fee_fallback ward ${request.wardCode}: ${result.rejected}`);
    return { fee: request.fallbackFee, isFallback: true };
  }

  private async askGhn({ wardCode, address, weightGrams }: ShippingFeeRequest): Promise<GhnFeeResult> {
    const [mapping] = await this.wardMappings.findByWardCodes([wardCode]);
    if (!mapping) return { ok: false, rejected: 'ward is not mapped to GHN' };
    try {
      return await this.ghn.quoteFee({
        ghnWardId: mapping.ghnWardId,
        address: `${address}, ${mapping.ghnWardName}, ${mapping.ghnProvinceName}`,
        weightGrams,
        serviceTypeId: ghnServiceTypeFor(weightGrams),
      });
    } catch (error) {
      if (error instanceof UnavailableError) return { ok: false, rejected: error.message };
      throw error;
    }
  }
}
