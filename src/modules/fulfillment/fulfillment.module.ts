import { Module } from '@nestjs/common';
import { OutboxModule } from '#src/infrastructure/outbox/outbox.module.js';
import { GhnHttpClient } from '#src/modules/fulfillment/data/ghn/ghn-http.client.js';
import { PrismaAdministrativeUnitRepository } from '#src/modules/fulfillment/data/prisma/prisma-administrative-unit.repository.js';
import { PrismaShipmentRepository } from '#src/modules/fulfillment/data/prisma/prisma-shipment.repository.js';
import { AdministrativeUnitService } from '#src/modules/fulfillment/services/administrative-unit.service.js';
import { AdministrativeUnitRepository } from '#src/modules/fulfillment/services/contracts/administrative-unit.repository.js';
import { GhnClient } from '#src/modules/fulfillment/services/contracts/ghn-client.port.js';
import { ShipmentRepository } from '#src/modules/fulfillment/services/contracts/shipment.repository.js';
import { FulfillmentService } from '#src/modules/fulfillment/services/fulfillment.service.js';
import { ShipmentCreationService } from '#src/modules/fulfillment/services/shipment-creation.service.js';
import { ProvinceController } from '#src/modules/fulfillment/storefront/controllers/province.controller.js';

/** Danh mục đơn vị hành chính 2 cấp (`provinces`, `wards`) và Vận đơn GHN (`shipments`, Ticket 32). */
@Module({
  imports: [OutboxModule],
  controllers: [ProvinceController],
  providers: [
    AdministrativeUnitService,
    FulfillmentService,
    ShipmentCreationService,
    PrismaAdministrativeUnitRepository,
    { provide: AdministrativeUnitRepository, useExisting: PrismaAdministrativeUnitRepository },
    PrismaShipmentRepository,
    { provide: ShipmentRepository, useExisting: PrismaShipmentRepository },
    GhnHttpClient,
    { provide: GhnClient, useExisting: GhnHttpClient },
  ],
  exports: [FulfillmentService],
})
export class FulfillmentModule {}
