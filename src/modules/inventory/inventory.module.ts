import { Module } from '@nestjs/common';
import { AuthModule } from '#src/modules/auth/auth.module.js';
import { AdminInventoryService } from '#src/modules/inventory/services/admin-inventory.service.js';
import { InventoryService } from '#src/modules/inventory/services/inventory.service.js';
import { InventoryOverviewService } from '#src/modules/inventory/services/inventory-overview.service.js';
import { InventoryRepository } from '#src/modules/inventory/services/contracts/inventory.repository.js';
import { InventoryController } from '#src/modules/inventory/admin/controllers/inventory.controller.js';
import { PrismaInventoryRepository } from '#src/modules/inventory/data/prisma-inventory.repository.js';

@Module({
  imports: [AuthModule],
  controllers: [InventoryController],
  providers: [
    AdminInventoryService,
    InventoryOverviewService,
    InventoryService,
    PrismaInventoryRepository,
    { provide: InventoryRepository, useExisting: PrismaInventoryRepository },
  ],
  exports: [InventoryService],
})
export class InventoryModule {}
