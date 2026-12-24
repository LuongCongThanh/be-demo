import { Module } from '@nestjs/common';
import { PrismaAdministrativeUnitRepository } from '#src/modules/fulfillment/data/prisma-administrative-unit.repository.js';
import { AdministrativeUnitService } from '#src/modules/fulfillment/services/administrative-unit.service.js';
import { FulfillmentService } from '#src/modules/fulfillment/services/fulfillment.service.js';
import { AdministrativeUnitRepository } from '#src/modules/fulfillment/services/contracts/administrative-unit.repository.js';
import { ProvinceController } from '#src/modules/fulfillment/storefront/controllers/province.controller.js';

/** Danh mục đơn vị hành chính 2 cấp (`provinces`, `wards`). Vận đơn GHN và ánh xạ phường/xã thuộc Ticket 32. */
@Module({
  controllers: [ProvinceController],
  providers: [
    AdministrativeUnitService,
    FulfillmentService,
    PrismaAdministrativeUnitRepository,
    { provide: AdministrativeUnitRepository, useExisting: PrismaAdministrativeUnitRepository },
  ],
  exports: [FulfillmentService],
})
export class FulfillmentModule {}
