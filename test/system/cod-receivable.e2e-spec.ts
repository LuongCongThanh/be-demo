import { randomUUID } from 'node:crypto';
import { INestApplication } from '@nestjs/common';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { ConflictError } from '#src/common/errors/business-errors.js';
import { PrismaService } from '#src/infrastructure/database/prisma.service.js';
import { TransactionRunner } from '#src/infrastructure/database/transaction-runner.port.js';
import { PaymentService } from '#src/modules/payment/services/payment.service.js';
import { createTestApp } from '../support/create-test-app.js';

const PHONE_PREFIX = '0999126';

class FailAfterReceivable extends Error {}

/** Khoản thu COD trên PostgreSQL thật (Ticket 126): ràng buộc bảng, đổi trạng thái, và giao dịch của caller. */
describe('COD receivables on PostgreSQL (e2e)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let runner: TransactionRunner;
  let payments: PaymentService;

  beforeAll(async () => {
    app = (await createTestApp()).app;
    prisma = app.get(PrismaService);
    runner = app.get(TransactionRunner, { strict: false });
    payments = app.get(PaymentService, { strict: false });
  });

  afterAll(async () => {
    try {
      const orderId = { in: (await prisma.order.findMany({ where: { contactPhone: { startsWith: PHONE_PREFIX } } })).map(({ id }) => id) };
      await prisma.codCollection.deleteMany({ where: { orderId } });
      await prisma.orderFlag.deleteMany({ where: { orderId } });
      await prisma.order.deleteMany({ where: { id: orderId } });
    } finally {
      await app.close();
    }
  });

  /** Đơn COD `PLACED` tối thiểu, chưa có khoản thu (chỉ để thoả FK `cod_collections.order_id`). */
  async function codOrder(total = 330_000n): Promise<{ id: string; total: bigint }> {
    return prisma.order.create({
      data: {
        orderNumber: `COD-${randomUUID().slice(0, 13).toUpperCase()}`,
        status: 'PLACED',
        paymentMethod: 'COD',
        contactName: 'COD Receivable Test',
        contactPhone: `${PHONE_PREFIX}${String(Math.floor(Math.random() * 9000) + 1000)}`,
        shippingProvinceCode: '79',
        shippingWardCode: '26740',
        shippingAddress: '1 Le Loi',
        subtotal: total,
        shippingFee: 0n,
        total,
        totalWeightGrams: 100,
      },
      select: { id: true, total: true },
    });
  }

  const receivableOf = (orderId: string) => prisma.codCollection.findUnique({ where: { orderId } });

  it('BR-SHP-07 AC01: one receivable per order; COLLECTED needs collected_at and the amount is never negative [TC-COD-001]', async () => {
    const order = await codOrder();
    await runner.run(() => payments.createCodReceivable(order));

    await expect(prisma.codCollection.create({ data: { orderId: order.id, amount: order.total } })).rejects.toMatchObject({ code: 'P2002' });
    await expect(prisma.$executeRaw`UPDATE cod_collections SET status = 'COLLECTED' WHERE order_id = ${order.id}::uuid`).rejects.toThrow(
      /cod_collections_collected_at_ck/,
    );
    await expect(prisma.$executeRaw`UPDATE cod_collections SET collected_at = now() WHERE order_id = ${order.id}::uuid`).rejects.toThrow(
      /cod_collections_collected_at_ck/,
    );
    await expect(prisma.$executeRaw`UPDATE cod_collections SET amount = -1 WHERE order_id = ${order.id}::uuid`).rejects.toThrow(
      /cod_collections_amount_ck/,
    );
    expect(await receivableOf(order.id)).toMatchObject({ status: 'PENDING', amount: 330_000n, collectedAt: null });
  });

  it('T11: markCodCollected sets COLLECTED and collected_at once; a collected one cannot be cancelled, a cancelled one cannot be collected [TC-COD-007]', async () => {
    const collected = await codOrder();
    await runner.run(() => payments.createCodReceivable(collected));

    await expect(runner.run(() => payments.markCodCollected(collected.id))).resolves.toBe(true);
    const first = await receivableOf(collected.id);
    expect(first).toMatchObject({ status: 'COLLECTED', collectedAt: expect.any(Date) });
    await expect(runner.run(() => payments.markCodCollected(collected.id))).resolves.toBe(false);
    expect((await receivableOf(collected.id))?.collectedAt).toEqual(first?.collectedAt);
    await expect(runner.run(() => payments.cancelCodReceivable(collected.id))).rejects.toBeInstanceOf(ConflictError);

    const cancelled = await codOrder();
    await runner.run(() => payments.createCodReceivable(cancelled));
    await expect(runner.run(() => payments.cancelCodReceivable(cancelled.id))).resolves.toBe(true);
    await expect(runner.run(() => payments.markCodCollected(cancelled.id))).rejects.toBeInstanceOf(ConflictError);
    expect(await receivableOf(cancelled.id)).toMatchObject({ status: 'CANCELLED', collectedAt: null });
  });

  it('T2 AC07: a failure after createCodReceivable rolls the receivable back with the caller transaction [TC-COD-009]', async () => {
    const order = await codOrder();

    await expect(
      runner.run(async () => {
        await payments.createCodReceivable(order);
        throw new FailAfterReceivable('fail after the receivable was written');
      }),
    ).rejects.toBeInstanceOf(FailAfterReceivable);

    expect(await receivableOf(order.id)).toBeNull();
  });

  it('T2 AC07: control — the same call committed keeps exactly one receivable, so the rollback case is not vacuous', async () => {
    const order = await codOrder(150_000n);

    await runner.run(() => payments.createCodReceivable(order));

    expect(await prisma.codCollection.count({ where: { orderId: order.id } })).toBe(1);
    expect(await receivableOf(order.id)).toMatchObject({ status: 'PENDING', amount: 150_000n });
  });
});
