import { Logger } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { ghnWardSyncLines } from '#src/modules/fulfillment/models/ghn-ward-mapping.model.js';
import { GhnWardSyncService } from '#src/modules/fulfillment/services/ghn-ward-sync.service.js';
import { SyncGhnWardsModule } from '#src/sync-ghn-wards.module.js';

/**
 * Lệnh chạy một lần `npm run ghn:sync-wards` (sau `npm run build`): khớp phường/xã với danh mục GHN theo tên, in phường
 * chưa khớp kèm phường GHN chưa dùng để Admin ánh xạ tay (US-1004). Chạy lại được; lỗi GHN hay DB → mã thoát 1.
 */
const logger = new Logger('SyncGhnWards');
const app = await NestFactory.createApplicationContext(SyncGhnWardsModule, { logger: ['warn', 'error', 'log'] });
try {
  const report = await app.get(GhnWardSyncService, { strict: false }).sync();
  for (const line of ghnWardSyncLines(report)) logger.log(line);
} catch (error) {
  logger.error(`GHN ward sync failed: ${error instanceof Error ? error.message : String(error)}`);
  process.exitCode = 1;
} finally {
  await app.close();
}
