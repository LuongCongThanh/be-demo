import { Inject, Injectable } from '@nestjs/common';
import { TransactionHost } from '@nestjs-cls/transactional';
import { Clock } from '#src/infrastructure/clock/clock.port.js';
import type { PrismaTransactionHost } from '#src/infrastructure/database/cls-transaction-runner.js';
import { assertOutboxEvent } from '#src/infrastructure/outbox/outbox-event.util.js';
import { Outbox, type OutboxEventInput } from '#src/infrastructure/outbox/outbox.port.js';

/**
 * Adapter của `Outbox`: ghi `outbox_events` bằng client của giao dịch đang mở (như `AuditLogService`),
 * dòng `PENDING` đến hạn ngay. Không có giao dịch thì ném lỗi thay vì tự mở (spec Ticket 125 Q10).
 */
@Injectable()
export class OutboxService extends Outbox {
  constructor(
    @Inject(TransactionHost) private readonly txHost: PrismaTransactionHost,
    private readonly clock: Clock,
  ) {
    super();
  }

  async publish(event: OutboxEventInput): Promise<string> {
    assertOutboxEvent(event);
    if (!this.txHost.isTransactionActive()) {
      throw new Error('Outbox.publish requires an active transaction: call it inside TransactionRunner.run()');
    }
    const row = await this.txHost.tx.outboxEvent.create({
      data: {
        type: event.type,
        aggregateType: event.aggregateType,
        aggregateId: event.aggregateId,
        payload: event.payload,
        nextAttemptAt: this.clock.now(),
      },
      select: { id: true },
    });
    return row.id;
  }
}
