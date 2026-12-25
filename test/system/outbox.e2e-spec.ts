import { Logger } from '@nestjs/common';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { FakeClock } from '#src/infrastructure/clock/testing/fake-clock.js';
import { PrismaService } from '#src/infrastructure/database/prisma.service.js';
import { TransactionRunner } from '#src/infrastructure/database/transaction-runner.port.js';
import { OutboxConsumers } from '#src/infrastructure/outbox/outbox-consumer.port.js';
import { OutboxDispatcherService } from '#src/infrastructure/outbox/outbox-dispatcher.service.js';
import { OutboxMaintenanceService } from '#src/infrastructure/outbox/outbox-maintenance.service.js';
import { Outbox } from '#src/infrastructure/outbox/outbox.port.js';
import { OutboxWorker } from '#src/infrastructure/outbox/outbox-worker.service.js';
import { JobQueue } from '#src/infrastructure/queue/job-queue.port.js';
import { createTestApp } from '../support/create-test-app.js';
import { createTestWorker, type TestWorker } from '../support/create-test-worker.js';

/** Mọi dòng của spec mang aggregate_type này để dọn mà không chạm dòng của spec khác. */
const AGGREGATE_TYPE = 'e2e-outbox';
const ORDER_ID = '7d3f0d6e-3f3c-4a8e-9d51-0c7f5b2a9e01';
const START = new Date('2026-12-23T10:00:00.000Z');
const MINUTE = 60_000;

/** Outbox dùng chung trên PostgreSQL và Redis thật (Ticket 125, ADR 0003, ADR 0007). */
describe('Transactional outbox on PostgreSQL and BullMQ (e2e)', () => {
  let worker: TestWorker;
  let prisma: PrismaService;
  let outbox: Outbox;
  let transactions: TransactionRunner;
  let dispatcher: OutboxDispatcherService;
  let clock: FakeClock;

  const event = (type = 'ordering.order-placed') => ({
    type,
    aggregateType: AGGREGATE_TYPE,
    aggregateId: ORDER_ID,
    payload: { orderId: ORDER_ID, orderNumber: 'E2E-OBX-1' },
  });
  const rows = () => prisma.outboxEvent.findMany({ where: { aggregateType: AGGREGATE_TYPE } });
  const row = (id: string) => prisma.outboxEvent.findUniqueOrThrow({ where: { id } });
  const publish = (type?: string) => transactions.run(() => outbox.publish(event(type)));

  beforeAll(async () => {
    clock = new FakeClock(START);
    worker = await createTestWorker({ clock });
    prisma = worker.moduleRef.get(PrismaService);
    outbox = worker.moduleRef.get(Outbox);
    transactions = worker.moduleRef.get(TransactionRunner);
    dispatcher = worker.moduleRef.get(OutboxDispatcherService);
  });

  beforeEach(async () => {
    clock.set(START);
    await prisma.outboxEvent.deleteMany({ where: { aggregateType: AGGREGATE_TYPE } });
  });

  afterAll(async () => {
    await prisma?.outboxEvent.deleteMany({ where: { aggregateType: AGGREGATE_TYPE } });
    await worker?.close();
  });

  it('ADR 0007 AC01: the status enum and the partial index on next_attempt_at for PENDING and ENQUEUED rows exist [TC-OBX-001]', async () => {
    const values = await prisma.$queryRaw<{ value: string }[]>`SELECT unnest(enum_range(NULL::"OutboxEventStatus"))::text AS value`;
    expect(values.map((value) => value.value)).toEqual(['PENDING', 'ENQUEUED', 'DONE', 'FAILED']);

    const [index] = await prisma.$queryRaw<{ indexdef: string }[]>`
      SELECT indexdef FROM pg_indexes WHERE tablename = 'outbox_events' AND indexname = 'outbox_events_due_idx'`;
    expect(index.indexdef).toMatch(/\(next_attempt_at\) WHERE/);
    expect(index.indexdef).toContain("'PENDING'");
    expect(index.indexdef).toContain("'ENQUEUED'");
    expect(index.indexdef).not.toContain("'DONE'");
  });

  it('ADR 0003 AC02: an outbox row written in a rolled back transaction is gone [TC-OBX-002]', async () => {
    await expect(
      transactions.run(async () => {
        await outbox.publish(event());
        throw new Error('domain change failed');
      }),
    ).rejects.toThrow('domain change failed');

    await expect(rows()).resolves.toEqual([]);
  });

  it('ADR 0003 AC02: an outbox row written in a committed transaction is PENDING and due now [TC-OBX-003]', async () => {
    const eventId = await publish();

    await expect(rows()).resolves.toEqual([
      expect.objectContaining({
        id: eventId,
        type: 'ordering.order-placed',
        aggregateId: ORDER_ID,
        payload: { orderId: ORDER_ID, orderNumber: 'E2E-OBX-1' },
        status: 'PENDING',
        attempts: 0,
        nextAttemptAt: START,
        processedAt: null,
      }),
    ]);
    await expect(outbox.publish(event())).rejects.toThrow(/active transaction/);
  });

  it('ADR 0007 AC03: dispatch adds a due PENDING row to BullMQ and marks it ENQUEUED [TC-OBX-004]', async () => {
    const due = await publish();
    const later = await publish();
    await prisma.outboxEvent.update({ where: { id: later }, data: { nextAttemptAt: new Date(START.getTime() + 1) } });

    await expect(dispatcher.dispatchDue()).resolves.toBe(1);

    await expect(row(due)).resolves.toMatchObject({ status: 'ENQUEUED', nextAttemptAt: new Date(START.getTime() + 15 * MINUTE) });
    await expect(row(later)).resolves.toMatchObject({ status: 'PENDING' });
    const job = await worker.queue.getJob(due);
    expect(job).toMatchObject({ name: 'process', data: { eventId: due } });
    await expect(worker.queue.getJob(later)).resolves.toBeUndefined();
  });

  it('ADR 0007 AC03: reconcile enqueues again a row stuck in ENQUEUED past 15 minutes and leaves a fresh one [TC-OBX-005]', async () => {
    const stuck = await publish();
    const fresh = await publish();
    await prisma.outboxEvent.update({ where: { id: stuck }, data: { status: 'ENQUEUED', nextAttemptAt: START } });
    await prisma.outboxEvent.update({ where: { id: fresh }, data: { status: 'ENQUEUED', nextAttemptAt: new Date(START.getTime() + 1) } });

    await expect(dispatcher.reconcileStuck()).resolves.toBe(1);

    await expect(row(stuck)).resolves.toMatchObject({ status: 'ENQUEUED', nextAttemptAt: new Date(START.getTime() + 15 * MINUTE) });
    await expect(row(fresh)).resolves.toMatchObject({ status: 'ENQUEUED', nextAttemptAt: new Date(START.getTime() + 1) });
    await expect(worker.queue.getJob(stuck)).resolves.toMatchObject({ name: 'process' });
    await expect(worker.queue.getJob(fresh)).resolves.toBeUndefined();
  });

  describe('processing through the BullMQ worker', () => {
    let consumers: OutboxConsumers;
    let maintenance: OutboxMaintenanceService;
    const delivered: { type: string; sideEffect: string; dedupKey: string }[] = [];
    const sideEffects = new Set<string>();
    const failuresLeft = new Map<string, number>();

    /** Consumer thử nghiệm: ghi mỗi lần nhận; tác dụng phụ idempotent theo dedup key; lỗi theo số lần đặt trước. */
    const register = (type: string, sideEffect: string, alwaysFails = false) =>
      consumers.register({
        type,
        sideEffect,
        handle: async (_event, dedupKey) => {
          delivered.push({ type, sideEffect, dedupKey });
          const left = failuresLeft.get(sideEffect) ?? 0;
          if (alwaysFails || left > 0) {
            failuresLeft.set(sideEffect, left - 1);
            throw new Error(`${sideEffect} is down`);
          }
          sideEffects.add(dedupKey);
        },
      });
    const deliveredTo = (sideEffect: string) => delivered.filter((entry) => entry.sideEffect === sideEffect);
    const settle = (id: string, done: (current: Awaited<ReturnType<typeof row>>) => boolean) =>
      vi.waitFor(
        async () => {
          const current = await row(id);
          if (!done(current)) throw new Error(`row ${id} is still ${current.status}/${current.attempts}`);
          return current;
        },
        { timeout: 10_000, interval: 50 },
      );

    beforeAll(async () => {
      consumers = worker.moduleRef.get(OutboxConsumers);
      maintenance = worker.moduleRef.get(OutboxMaintenanceService);
      register('testing.acknowledged', 'ack-side');
      register('testing.flaky', 'flaky-side');
      register('testing.broken', 'broken-side', true);
      register('testing.split', 'a-side');
      register('testing.split', 'b-side');
      await worker.moduleRef.get(OutboxWorker).startJobs();
    });

    it('ADR 0007 AC03: the worker schedules reconcile every 5 minutes and purge every day [TC-OBX-014]', async () => {
      // Other modules register their own recurring jobs on this queue (RecurringJobs); only the outbox's two matter here.
      const outboxJobs = new Set(['purge', 'reconcile']);
      const schedulers = (await worker.queue.getJobSchedulers()).filter(({ name }) => outboxJobs.has(name));

      expect(schedulers.map(({ name, every }) => ({ name, every })).sort((a, b) => a.name.localeCompare(b.name))).toEqual([
        { name: 'purge', every: 86_400_000 },
        { name: 'reconcile', every: 300_000 },
      ]);
    });

    it('ADR 0007 AC04: a row becomes DONE only after its consumer acknowledges [TC-OBX-006]', async () => {
      const id = await publish('testing.acknowledged');
      await dispatcher.dispatchDue();

      const done = await settle(id, (current) => current.status === 'DONE');

      expect(done).toMatchObject({ attempts: 0, processedAt: START, nextAttemptAt: null });
      expect(deliveredTo('ack-side')).toEqual([{ type: 'testing.acknowledged', sideEffect: 'ack-side', dedupKey: `${id}-ack-side` }]);
    });

    it('ADR 0007 AC04: a failing consumer sends the row back to PENDING with backoff and a later run makes it DONE [TC-OBX-007]', async () => {
      failuresLeft.set('flaky-side', 1);
      const id = await publish('testing.flaky');
      await dispatcher.dispatchDue();

      const retried = await settle(id, (current) => current.attempts === 1);
      expect(retried).toMatchObject({ status: 'PENDING', nextAttemptAt: new Date(START.getTime() + MINUTE) });
      await expect(dispatcher.dispatchDue()).resolves.toBe(0);

      clock.advance(MINUTE);
      await dispatcher.dispatchDue();
      await expect(settle(id, (current) => current.status === 'DONE')).resolves.toMatchObject({ attempts: 1 });
    });

    it('ADR 0007 AC04: the tenth failure makes the row FAILED with an error alert, never DONE [TC-OBX-008]', async () => {
      const alert = vi.spyOn(Logger.prototype, 'error');
      try {
        const id = await publish('testing.broken');
        await prisma.outboxEvent.update({ where: { id }, data: { attempts: 9 } });
        await dispatcher.dispatchDue();

        await expect(settle(id, (current) => current.status === 'FAILED')).resolves.toMatchObject({
          attempts: 10,
          nextAttemptAt: null,
          processedAt: null,
        });
        expect(alert).toHaveBeenCalledWith(expect.stringContaining(`outbox.event.failed eventId=${id} type=testing.broken attempts=10`));
      } finally {
        alert.mockRestore();
      }
    });

    it('ADR 0007 AC05: a redelivered event gives a consumer the same dedup key and its side effect happens once [TC-OBX-010]', async () => {
      failuresLeft.set('b-side', 1);
      const id = await publish('testing.split');
      await dispatcher.dispatchDue();
      await settle(id, (current) => current.attempts === 1);

      clock.advance(MINUTE);
      await dispatcher.dispatchDue();
      await settle(id, (current) => current.status === 'DONE');

      expect(deliveredTo('a-side').map((entry) => entry.dedupKey)).toEqual([`${id}-a-side`, `${id}-a-side`]);
      expect([...sideEffects].filter((key) => key.startsWith(id))).toEqual([`${id}-a-side`, `${id}-b-side`]);
    });

    it('ADR 0007 AC04: an event type with no consumer takes the retry path and is not DONE [TC-OBX-011]', async () => {
      const id = await publish('testing.orphan');
      await dispatcher.dispatchDue();

      await expect(settle(id, (current) => current.attempts === 1)).resolves.toMatchObject({
        status: 'PENDING',
        processedAt: null,
        nextAttemptAt: new Date(START.getTime() + MINUTE),
      });
    });

    it('ADR 0007 AC04: the metrics endpoint shows the FAILED count, the oldest PENDING age and how long ENQUEUED rows are overdue [TC-OBX-009]', async () => {
      // API dùng giờ thật: mốc của dòng đặt theo giờ thật, mỗi spec bắt đầu với bảng không còn dòng nào của spec.
      const [failed, pending, overdue, fresh] = (await Promise.all(
        ['testing.broken', 'testing.orphan', 'testing.orphan', 'testing.orphan'].map((type) => publish(type)),
      )) as [string, string, string, string];
      const realAgo = (minutes: number) => new Date(Date.now() - minutes * MINUTE);
      await prisma.outboxEvent.update({ where: { id: failed }, data: { status: 'FAILED', attempts: 10, nextAttemptAt: null } });
      await prisma.outboxEvent.update({ where: { id: pending }, data: { createdAt: realAgo(60), nextAttemptAt: realAgo(-60) } });
      await prisma.outboxEvent.update({ where: { id: overdue }, data: { status: 'ENQUEUED', createdAt: realAgo(1), nextAttemptAt: realAgo(10) } });
      await prisma.outboxEvent.update({ where: { id: fresh }, data: { status: 'ENQUEUED', createdAt: realAgo(1), nextAttemptAt: realAgo(-14) } });
      const { app } = await createTestApp();
      try {
        const res = await request(app.getHttpServer()).get('/metrics');
        const gauge = (name: string) => Number(new RegExp(`^${name} ([\\d.]+)$`, 'm').exec(res.text)?.[1]);

        expect(res.status).toBe(200);
        expect(gauge('outbox_events_failed')).toBe(1);
        expect(gauge('outbox_oldest_pending_age_seconds')).toBeGreaterThanOrEqual(3600);
        expect(gauge('outbox_oldest_pending_age_seconds')).toBeLessThan(3660);
        // Chỉ dòng quá hạn kiểm 10 phút được tính, dòng còn hạn kiểm 14 phút thì không.
        expect(gauge('outbox_enqueued_overdue_seconds')).toBeGreaterThanOrEqual(600);
        expect(gauge('outbox_enqueued_overdue_seconds')).toBeLessThan(660);
      } finally {
        await app.close();
      }
    });

    it('06-compliance §5 AC07: DONE rows older than 90 days are deleted, younger and unfinished rows are kept [TC-OBX-013]', async () => {
      const ids = await Promise.all(['old', 'young', 'failed', 'pending'].map(() => publish('testing.acknowledged')));
      const [old, young, failed, pending] = ids as [string, string, string, string];
      const daysAgo = (days: number) => new Date(START.getTime() - days * 24 * 60 * MINUTE);
      await prisma.outboxEvent.update({ where: { id: old }, data: { status: 'DONE', processedAt: daysAgo(91), nextAttemptAt: null } });
      await prisma.outboxEvent.update({ where: { id: young }, data: { status: 'DONE', processedAt: daysAgo(89), nextAttemptAt: null } });
      await prisma.outboxEvent.update({ where: { id: failed }, data: { status: 'FAILED', createdAt: daysAgo(200), nextAttemptAt: null } });
      await prisma.outboxEvent.update({
        where: { id: pending },
        data: { createdAt: daysAgo(200), nextAttemptAt: new Date(START.getTime() + MINUTE) },
      });

      await maintenance.purgeDone();

      const left = await rows();
      expect(left.map((current) => current.id).sort()).toEqual([young, failed, pending].sort());
    });
  });

  it('ADR 0003 AC06: the API application runs no dispatcher, the worker context does [TC-OBX-012]', async () => {
    const { app } = await createTestApp();
    try {
      expect(() => app.get(OutboxDispatcherService, { strict: false })).toThrow();
      expect(() => app.get(JobQueue, { strict: false })).toThrow();
    } finally {
      await app.close();
    }
    expect(worker.moduleRef.get(OutboxDispatcherService)).toBeInstanceOf(OutboxDispatcherService);
    expect(worker.moduleRef.get(JobQueue)).toBeDefined();
  });
});
