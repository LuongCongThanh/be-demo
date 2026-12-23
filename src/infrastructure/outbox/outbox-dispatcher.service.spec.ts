import { Logger } from '@nestjs/common';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { FakeClock } from '#src/infrastructure/clock/testing/fake-clock.js';
import type { TransactionRunner } from '#src/infrastructure/database/transaction-runner.port.js';
import { OutboxDispatcherService } from '#src/infrastructure/outbox/outbox-dispatcher.service.js';
import type { OutboxStore } from '#src/infrastructure/outbox/outbox-store.port.js';
import type { JobQueue } from '#src/infrastructure/queue/job-queue.port.js';

const NOW = new Date('2026-12-23T10:00:00.000Z');
const FIFTEEN_MINUTES = 15 * 60_000;

afterEach(() => vi.restoreAllMocks());

function setup(claimed: string[], failingIds: string[] = []) {
  const log: string[] = [];
  const store = {
    claimDue: vi.fn(async () => claimed),
    claimStuck: vi.fn(async () => claimed),
    markEnqueued: vi.fn(async (ids: string[]) => void log.push(`mark ${ids.join(',')}`)),
    release: vi.fn(async () => undefined),
  };
  const queue = {
    add: vi.fn(async (_name: string, jobId: string) => {
      if (failingIds.includes(jobId)) throw new Error('Redis is down');
      log.push(`add ${jobId}`);
    }),
  };
  const transactions = { run: vi.fn(async <T>(work: () => Promise<T>) => work()) };
  const dispatcher = new OutboxDispatcherService(
    store as unknown as OutboxStore,
    queue as unknown as JobQueue,
    transactions as unknown as TransactionRunner,
    new FakeClock(NOW),
  );
  return { dispatcher, store, queue, log };
}

describe('OutboxDispatcherService.dispatchDue', () => {
  it('ADR 0007: marks due PENDING rows ENQUEUED with a 15 minute deadline, then adds one job per event id', async () => {
    const { dispatcher, store, queue, log } = setup(['e1', 'e2']);

    await expect(dispatcher.dispatchDue()).resolves.toBe(2);

    expect(store.claimDue).toHaveBeenCalledWith(NOW, 100);
    expect(store.markEnqueued).toHaveBeenCalledWith(['e1', 'e2'], new Date(NOW.getTime() + FIFTEEN_MINUTES));
    expect(queue.add).toHaveBeenCalledWith('process', 'e1', { eventId: 'e1' });
    expect(log).toEqual(['mark e1,e2', 'add e1', 'add e2']);
    expect(store.release).not.toHaveBeenCalled();
  });

  it('ADR 0007: does nothing when no row is due', async () => {
    const { dispatcher, store, queue } = setup([]);

    await expect(dispatcher.dispatchDue()).resolves.toBe(0);

    expect(store.markEnqueued).not.toHaveBeenCalled();
    expect(queue.add).not.toHaveBeenCalled();
  });

  it('ADR 0008: a row the queue refuses goes back to PENDING due now with the queue error logged; the others stay ENQUEUED', async () => {
    const warn = vi.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined);
    const { dispatcher, store } = setup(['e1', 'e2'], ['e2']);

    await expect(dispatcher.dispatchDue()).resolves.toBe(1);

    expect(store.release).toHaveBeenCalledWith(['e2'], NOW);
    expect(warn).toHaveBeenCalledWith(expect.stringMatching(/refused 1 event\(s\).*: Redis is down$/));
  });
});

describe('OutboxDispatcherService polling', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it('ADR 0007: dispatches every second until shutdown', async () => {
    const { dispatcher, store } = setup([]);
    dispatcher.startPolling();

    await vi.advanceTimersByTimeAsync(3_000);
    expect(store.claimDue).toHaveBeenCalledTimes(3);

    dispatcher.onApplicationShutdown();
    await vi.advanceTimersByTimeAsync(3_000);
    expect(store.claimDue).toHaveBeenCalledTimes(3);
  });

  it('ADR 0008: a failing run logs once per failure streak and the loop keeps going', async () => {
    const warn = vi.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined);
    const { dispatcher, store } = setup([]);
    store.claimDue.mockRejectedValueOnce(new Error('db down')).mockRejectedValueOnce(new Error('db down'));
    dispatcher.startPolling();

    await vi.advanceTimersByTimeAsync(3_000);

    expect(store.claimDue).toHaveBeenCalledTimes(3);
    expect(warn).toHaveBeenCalledTimes(1);
    expect(warn).toHaveBeenCalledWith('Outbox dispatch failed: db down');
    dispatcher.onApplicationShutdown();
  });
});

describe('OutboxDispatcherService.reconcileStuck', () => {
  it('ADR 0007: enqueues again ENQUEUED rows past their deadline and moves the deadline 15 minutes on', async () => {
    const { dispatcher, store, queue } = setup(['stuck']);

    await expect(dispatcher.reconcileStuck()).resolves.toBe(1);

    expect(store.claimStuck).toHaveBeenCalledWith(NOW, 100);
    expect(store.claimDue).not.toHaveBeenCalled();
    expect(store.markEnqueued).toHaveBeenCalledWith(['stuck'], new Date(NOW.getTime() + FIFTEEN_MINUTES));
    expect(queue.add).toHaveBeenCalledWith('process', 'stuck', { eventId: 'stuck' });
  });
});
