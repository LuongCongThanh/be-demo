import { Injectable, Logger } from '@nestjs/common';
import { Gauge } from 'prom-client';
import { Clock } from '#src/infrastructure/clock/clock.port.js';
import { MetricsService } from '#src/infrastructure/observability/metrics/metrics.service.js';
import { OutboxStore, type OutboxStats } from '#src/infrastructure/outbox/outbox-store.port.js';

/**
 * Số liệu outbox trên `/metrics` của API (08-operations: cảnh báo dòng `FAILED`, `ENQUEUED` quá hạn kiểm
 * 15 phút, `PENDING` tồn đọng). Worker không có cổng HTTP nên số liệu đọc từ PostgreSQL lúc Prometheus scrape.
 */
@Injectable()
export class OutboxMetricsService {
  private readonly log = new Logger(OutboxMetricsService.name);

  constructor(metrics: MetricsService, store: OutboxStore, clock: Clock) {
    const read = async (): Promise<OutboxStats | null> => {
      try {
        return await store.stats(clock.now());
      } catch (error) {
        // DB lỗi thì bỏ qua số liệu outbox, `/metrics` vẫn trả các số liệu khác.
        this.log.warn(`Outbox metrics unavailable: ${(error as Error).message}`);
        return null;
      }
    };
    new Gauge({
      name: 'outbox_events_failed',
      help: 'Outbox events that used every retry without a downstream acknowledgement (ADR 0007)',
      registers: [metrics.registry],
      async collect() {
        const stats = await read();
        if (stats) this.set(stats.failed);
      },
    });
    new Gauge({
      name: 'outbox_oldest_pending_age_seconds',
      help: 'Age of the oldest outbox event still PENDING',
      registers: [metrics.registry],
      async collect() {
        const stats = await read();
        if (stats) this.set(stats.oldestPendingSeconds);
      },
    });
    new Gauge({
      name: 'outbox_enqueued_overdue_seconds',
      help: 'How long the most overdue ENQUEUED outbox event is past its 15 minute check deadline; 0 when none is',
      registers: [metrics.registry],
      async collect() {
        const stats = await read();
        if (stats) this.set(stats.enqueuedOverdueSeconds);
      },
    });
  }
}
