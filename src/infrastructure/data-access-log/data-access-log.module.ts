import { Module } from '@nestjs/common';
import { DataAccessLog } from '#src/infrastructure/data-access-log/data-access-log.port.js';
import { PrismaDataAccessLogService } from '#src/infrastructure/data-access-log/prisma-data-access-log.service.js';

@Module({
  providers: [PrismaDataAccessLogService, { provide: DataAccessLog, useExisting: PrismaDataAccessLogService }],
  exports: [DataAccessLog],
})
export class DataAccessLogModule {}
