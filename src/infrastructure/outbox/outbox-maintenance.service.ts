import { Injectable, Logger } from '@nestjs/common';
import { Clock } from '#src/infrastructure/clock/clock.port.js';
import { OUTBOX_PURGE_BATCH_SIZE } from '#src/infrastructure/outbox/outbox.constants.js';
import { purgeCutoff } from '#src/infrastructure/outbox/outbox-event.util.js';
import { OutboxStore } from '#src/infrastructure/outbox/outbox-store.port.js';

/** Job dọn hằng ngày: xoá dòng `DONE` xử lý xong quá 90 ngày, theo lô (business/06 mục 5). `FAILED` giữ lại. */
@Injectable()
export class OutboxMaintenanceService {
  private readonly log = new Logger(OutboxMaintenanceService.name);

  constructor(
    private readonly store: OutboxStore,
    private readonly clock: Clock,
  ) {}

  async purgeDone(): Promise<number> {
    const before = purgeCutoff(this.clock.now());
    let total = 0;
    let deleted: number;
    do {
      deleted = await this.store.purgeDone(before, OUTBOX_PURGE_BATCH_SIZE);
      total += deleted;
    } while (deleted === OUTBOX_PURGE_BATCH_SIZE);
    if (total > 0) this.log.log(`Deleted ${total} DONE outbox event(s) processed before ${before.toISOString()}`);
    return total;
  }
}
