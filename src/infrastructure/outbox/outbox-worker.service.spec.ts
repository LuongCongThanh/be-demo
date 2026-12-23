import { describe, expect, it, vi } from 'vitest';
import type { OutboxDispatcherService } from '#src/infrastructure/outbox/outbox-dispatcher.service.js';
import type { OutboxMaintenanceService } from '#src/infrastructure/outbox/outbox-maintenance.service.js';
import type { OutboxProcessorService } from '#src/infrastructure/outbox/outbox-processor.service.js';
import { OutboxWorker } from '#src/infrastructure/outbox/outbox-worker.service.js';
import { JobQueue, type JobData, type JobHandlers } from '#src/infrastructure/queue/job-queue.port.js';

/** JobQueue trong bộ nhớ: ghi handler và lịch đã đăng ký. */
class InMemoryJobQueue extends JobQueue {
  handlers: JobHandlers = {};
  schedules: [string, number][] = [];

  async add(): Promise<void> {}

  async schedule(name: string, everyMs: number): Promise<void> {
    this.schedules.push([name, everyMs]);
  }

  process(handlers: JobHandlers): void {
    this.handlers = handlers;
  }

  run(name: string, data: JobData = {}): Promise<unknown> {
    return this.handlers[name]!(data);
  }
}

function setup() {
  const dispatcher = { reconcileStuck: vi.fn(async () => 0), startPolling: vi.fn() };
  const processor = { process: vi.fn(async () => undefined) };
  const maintenance = { purgeDone: vi.fn(async () => 0) };
  const queue = new InMemoryJobQueue();
  const worker = new OutboxWorker(
    dispatcher as unknown as OutboxDispatcherService,
    processor as unknown as OutboxProcessorService,
    maintenance as unknown as OutboxMaintenanceService,
    queue,
  );
  return { worker, dispatcher, processor, maintenance, queue };
}

describe('OutboxWorker', () => {
  it('ADR 0007: start schedules reconcile every 5 minutes and purge every day, then starts the dispatcher loop', async () => {
    const { worker, dispatcher, queue } = setup();

    await worker.start();

    expect(queue.schedules).toEqual([
      ['reconcile', 300_000],
      ['purge', 86_400_000],
    ]);
    expect(dispatcher.startPolling).toHaveBeenCalledTimes(1);
  });

  it('ADR 0007: each job name runs its service: process the event id, reconcile stuck rows, purge old DONE rows', async () => {
    const { worker, dispatcher, processor, maintenance, queue } = setup();
    await worker.startJobs();

    await queue.run('process', { eventId: 'e1' });
    await queue.run('reconcile');
    await queue.run('purge');

    expect(processor.process).toHaveBeenCalledWith('e1');
    expect(dispatcher.reconcileStuck).toHaveBeenCalledTimes(1);
    expect(maintenance.purgeDone).toHaveBeenCalledTimes(1);
    expect(dispatcher.startPolling).not.toHaveBeenCalled();
  });
});
