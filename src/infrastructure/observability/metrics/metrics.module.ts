import { Module } from '@nestjs/common';
import { APP_INTERCEPTOR } from '@nestjs/core';
import { MetricsController } from '#src/infrastructure/observability/metrics/metrics.controller.js';
import { MetricsInterceptor } from '#src/infrastructure/observability/metrics/metrics.interceptor.js';
import { MetricsService } from '#src/infrastructure/observability/metrics/metrics.service.js';
import { OutboxMetricsService } from '#src/infrastructure/outbox/outbox-metrics.service.js';
import { OutboxModule } from '#src/infrastructure/outbox/outbox.module.js';

@Module({
  // Số liệu outbox đọc PostgreSQL lúc scrape (Ticket 125); OutboxModule không kết nối Redis.
  imports: [OutboxModule],
  controllers: [MetricsController],
  providers: [MetricsService, OutboxMetricsService, { provide: APP_INTERCEPTOR, useClass: MetricsInterceptor }],
})
export class MetricsModule {}
