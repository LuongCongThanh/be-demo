import { Inject, Injectable } from '@nestjs/common';
import { TransactionHost } from '@nestjs-cls/transactional';
import type { PrismaTransactionHost } from '#src/infrastructure/database/cls-transaction-runner.js';
import { PaymentRepository, type NewPaymentNotification } from '#src/modules/payment/services/contracts/payment.repository.js';
import type { MoneyReceipt, NewPayment, Payment, PaymentReference } from '#src/modules/payment/models/payment.model.js';
import { asJson, PAYMENT_SELECT, toPayment } from '#src/modules/payment/data/prisma/payment-prisma.js';

@Injectable()
export class PrismaPaymentRepository extends PaymentRepository {
  constructor(@Inject(TransactionHost) private readonly txHost: PrismaTransactionHost) {
    super();
  }

  async create(payment: NewPayment): Promise<Payment> {
    return toPayment(await this.txHost.tx.payment.create({ data: payment, select: PAYMENT_SELECT }));
  }

  async findById(id: string): Promise<Payment | null> {
    const row = await this.txHost.tx.payment.findUnique({ where: { id }, select: PAYMENT_SELECT });
    return row ? toPayment(row) : null;
  }

  async findByTxnRef(gatewayTxnRef: string): Promise<Payment | null> {
    const row = await this.txHost.tx.payment.findUnique({ where: { gatewayTxnRef }, select: PAYMENT_SELECT });
    return row ? toPayment(row) : null;
  }

  async savePaymentUrl(id: string, paymentUrl: string): Promise<Payment> {
    // Hai request retry cùng lúc: chỉ URL ghi trước được giữ, request sau đọc lại URL đó.
    await this.txHost.tx.payment.updateMany({ where: { id, paymentUrl: null }, data: { paymentUrl } });
    return toPayment(await this.txHost.tx.payment.findUniqueOrThrow({ where: { id }, select: PAYMENT_SELECT }));
  }

  async addNotification(notification: NewPaymentNotification): Promise<{ id: string; processedAt: Date | null }> {
    const { tx } = this.txHost;
    // skipDuplicates = ON CONFLICT DO NOTHING: trùng (gateway, dedup_key) không ném P2002, giao dịch còn dùng được.
    await tx.paymentNotification.createMany({
      data: [{ ...notification, rawPayload: asJson(notification.rawPayload) }],
      skipDuplicates: true,
    });
    return tx.paymentNotification.findUniqueOrThrow({
      where: { gateway_dedupKey: { gateway: notification.gateway, dedupKey: notification.dedupKey } },
      select: { id: true, processedAt: true },
    });
  }

  async markNotificationProcessed(id: string, processedAt: Date): Promise<void> {
    await this.txHost.tx.paymentNotification.update({ where: { id }, data: { processedAt } });
  }

  async lockFirstSucceeded(orderId: string): Promise<MoneyReceipt | null> {
    this.assertTransaction('lockFirstSucceeded');
    const rows = await this.txHost.tx.$queryRaw<ReceiptRow[]>`
      SELECT id, order_id, amount_captured FROM payments
      WHERE order_id = ${orderId}::uuid AND status = 'SUCCEEDED' AND amount_captured > 0
      ORDER BY succeeded_at, created_at, id LIMIT 1 FOR UPDATE`;
    return toReceipt(rows[0]);
  }

  async lockCaptured(paymentId: string): Promise<MoneyReceipt | null> {
    this.assertTransaction('lockCaptured');
    const rows = await this.txHost.tx.$queryRaw<ReceiptRow[]>`
      SELECT id, order_id, amount_captured FROM payments WHERE id = ${paymentId}::uuid AND amount_captured > 0 FOR UPDATE`;
    return toReceipt(rows[0]);
  }

  async findReferences(ids: string[]): Promise<PaymentReference[]> {
    if (ids.length === 0) return [];
    return this.txHost.tx.payment.findMany({ where: { id: { in: ids } }, select: { id: true, orderId: true, gateway: true, gatewayTxnRef: true } });
  }

  private assertTransaction(method: string): void {
    if (!this.txHost.isTransactionActive()) {
      throw new Error(`${method} requires an active transaction: call it inside TransactionRunner.run()`);
    }
  }
}

interface ReceiptRow {
  id: string;
  order_id: string;
  amount_captured: bigint;
}

function toReceipt(row: ReceiptRow | undefined): MoneyReceipt | null {
  return row ? { kind: 'PAYMENT', id: row.id, orderId: row.order_id, amountReceived: row.amount_captured } : null;
}
