import { Injectable, OnModuleInit, OnModuleDestroy } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PrismaClient } from '#src/generated/prisma/client.js';
import { PrismaPg } from '@prisma/adapter-pg';

@Injectable()
export class PrismaService extends PrismaClient implements OnModuleInit, OnModuleDestroy {
  // Dùng thẳng tham số `config` (chưa phải `this.config`) vì `this` chưa dùng
  // được trước khi gọi `super()` — tham số constructor thì dùng được.
  constructor(config: ConfigService) {
    super({
      // Ép phiên DB về UTC: adapter-pg gửi `timestamptz` không kèm múi giờ, nên trên DB đặt
      // TimeZone khác UTC thì `expires_at` lệch so với `clock_timestamp()` (spec 88 Q10).
      adapter: new PrismaPg({ connectionString: config.get<string>('DATABASE_URL'), options: '-c TimeZone=UTC' }),
    });
  }

  async onModuleInit() {
    await this.$connect();
  }

  async onModuleDestroy() {
    await this.$disconnect();
  }
}
