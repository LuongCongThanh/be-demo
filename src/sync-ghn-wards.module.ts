import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { validate } from '#src/config/env.validation.js';
import { ClockModule } from '#src/infrastructure/clock/clock.module.js';
import { createClsModule } from '#src/infrastructure/database/cls.config.js';
import { PrismaModule } from '#src/infrastructure/database/prisma.module.js';
import { FulfillmentModule } from '#src/modules/fulfillment/fulfillment.module.js';

/** Gốc của lệnh đồng bộ phường/xã GHN (`src/sync-ghn-wards.ts`): chỉ `fulfillment`, không HTTP. */
@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true, validate }),
    createClsModule({ mountMiddleware: false }),
    PrismaModule,
    ClockModule,
    FulfillmentModule,
  ],
})
export class SyncGhnWardsModule {}
